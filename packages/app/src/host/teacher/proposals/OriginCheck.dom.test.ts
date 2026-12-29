// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { LiveView } from "@/client/live-reader";
import { createTextAnchor } from "../../../../../editor-core/src/document/collaboration";
import { teacherProposalsMessages as t } from "./messages.hr";
import { shownSnapshot } from "./OriginCheck";
import ProposalsPanel from "./ProposalsPanel";
import { createProposalsPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.unstubAllGlobals());

const binding = { documentId: "doc-a", revision: 6, hash: "a".repeat(64), submitted: false };
const nodeId = "11111111-1111-4111-8111-111111111111";
const range = { suggestionId: "5a5a5a5a-0000-4000-8000-000000000001", nodeId, start: 2, end: 5, source: "teacher-suggestion" };
const view = { hash: binding.hash, submitted: false, connection: "live", document: { nodes: [
  { type: "paragraph", id: nodeId, children: [{ type: "text", text: "🌊dan" }] },
] } } as unknown as LiveView;
const snapshot = shownSnapshot("doc-a", view, 6, binding)!;
const row = { suggestionId: range.suggestionId, text: "dan", state: "accepted", isOwn: false,
  anchor: createTextAnchor({ nodeId: nodeId as never, nodeText: "noć", start: 0, end: 3 }),
  baseHash: binding.hash, createdWindow: "2026-10-10T10:00:00.000Z", decidedWindow: "2026-10-10T10:05:00.000Z" };
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

it("does not use a legacy best guess, a stale snapshot or a different work", () => {
  expect(snapshot.blocks).toMatchObject([{ id: nodeId, text: "🌊dan" }]);
  expect(shownSnapshot("doc-a", view, 6, undefined)).toBeUndefined();
  expect(shownSnapshot("doc-b", view, 6, binding)).toBeUndefined();
  expect(shownSnapshot("doc-a", view, 7, binding)).toBeUndefined();
  for (const patch of [{ hash: "b".repeat(64) }, { submitted: true }, { connection: "retrying" as const },
    { awaitingPublication: true }, { document: null }]) {
    expect(shownSnapshot("doc-a", { ...view, ...patch }, 6, binding)).toBeUndefined();
  }
});

it("checks only on demand and distinguishes no binding from a confirmed application", async () => {
  const send = createProposalsPort({ baseUrl: "https://ductura.test", fetchImpl: async () => response({ suggestions: [row] }) });
  let live = true;
  const current = () => live;
  const api = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", api);
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = (value: typeof snapshot | undefined) => act(async () => {
    root.render(h(ProposalsPanel, { documentId: "doc-a", send, current, snapshot: value }));
  });
  const click = (label = t.checkVersion(6)) => act(async () => {
    [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click();
  });
  const confirmed = t.confirmed(1, 6, false);
  try {
    await render(undefined);
    expect(host.textContent).not.toContain(t.checkVersion(6));
    await render(snapshot);
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(response({ revision: 6, ranges: [] }));
    await click();
    expect(host.textContent).toContain(t.noBinding);
    expect(host.textContent).toContain(t.limit);
    expect(host.textContent).not.toContain(confirmed);
    api.mockResolvedValueOnce(response({ revision: 6, ranges: [range] }));
    await click();
    expect(host.textContent).toContain(confirmed);
    expect(host.textContent).not.toContain(nodeId);
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
      expect(host.textContent).not.toContain(confirmed);
    });
    api.mockResolvedValueOnce(response({ revision: 6, ranges: [range] }));
    await click();
    expect(host.textContent).toContain(confirmed);
    await click(t.refresh);
    expect(host.textContent).not.toContain(confirmed);
    for (const change of ["snapshot", "refresh", "pagehide", "session"]) {
      let finish!: (value: Response) => void;
      api.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      await click();
      expect(host.textContent).toContain(t.checking);
      if (change === "snapshot") await render({ ...snapshot, revision: 7 });
      if (change === "refresh") await click(t.refresh);
      if (change === "pagehide") act(() => { window.dispatchEvent(new Event("pagehide")); });
      if (change === "session") live = false;
      await act(async () => { finish(response({ revision: 6, ranges: [range] })); });
      expect(host.textContent).not.toContain(confirmed);
      await render(snapshot);
    }
    expect(host.textContent).not.toContain(t.checkVersion(6));
  } finally { act(() => root.unmount()); }
});
