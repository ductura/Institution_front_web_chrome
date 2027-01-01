// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { createTextAnchor } from "../../../../../editor-core/src/document/collaboration";
import ProposalsPanel from "./ProposalsPanel";
import { createProposalsPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("offers only refresh for a pending teacher proposal and displays a confirmed decision after refresh", async () => {
  const anchor = createTextAnchor({ nodeId: "22222222-2222-4222-8222-222222222222" as never,
    nodeText: "Ovaj odnos slabi.", start: 0, end: 10 });
  const row = { suggestionId: "33333333-3333-4333-8333-333333333333", anchor, text: "Taj odnos",
    isOwn: true, baseHash: "a".repeat(64), createdWindow: "2026-11-03T08:15:00.000Z" };
  let accepted = false;
  const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ suggestions: [
    { ...row, state: accepted ? "accepted" : "pending", decidedWindow: accepted ? "2026-11-03T08:30:00.000Z" : null },
  ] }), { status: 200, headers: { "content-type": "application/json" } }));
  const send = createProposalsPort({ baseUrl: "https://ductura.test", fetchImpl: fetchImpl as never });
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(h(ProposalsPanel, { documentId: "d", send, current: () => true })));
    expect(host.querySelector("article")?.textContent).toContain("na čekanju");
    expect(host.querySelector("ins")?.textContent).toBe("Taj odnos");
    expect(host.textContent).not.toMatch(/povući|povuci|povučen/i);
    expect([...host.querySelectorAll("button")].map(b => b.textContent)).toEqual(["Osvježi prijedloge"]);
    accepted = true;
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toContain("Student je prihvatio prijedlog izmjene: 1 od 1.");
    expect(host.querySelector("article button")).toBeNull();
    expect(fetchImpl.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(Array(2).fill("/api/v1/suggestions/list-with-reasons"));
  } finally { act(() => root.unmount()); }
});
