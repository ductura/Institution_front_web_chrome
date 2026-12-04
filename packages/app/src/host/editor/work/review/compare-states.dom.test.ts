// @vitest-environment jsdom
// B46, B44, B58, B24, D69: the comparison dialog of the Mentor card reads work.submitted-round.get and
// work.versions.get honestly: loading, ready, failed, and "Čeka Poslužitelja" on a 403. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RevisionActionsHost } from "./ReviewHost";
import { reviewHostHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const DOC = "doc-demo-1";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ROUND = {
  fromRevision: 1, toRevision: 2, changed: true,
  blocks: [{ kind: "paragraph", text: "Izmišljeni dodani odlomak.", change: "added" }],
};
const VERSIONS = { versions: [
  { kind: "submission", revision: 2, savedMinute: "2026-12-01T10:00:00.000Z", afterDeadline: false },
  { kind: "submission", revision: 1, savedMinute: "2026-11-28T10:00:00.000Z", afterDeadline: false },
], nextBeforeRevision: null };

describe("comparison dialog states", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const open = async (route: (url: string) => Response | null) => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => route(String(input)) ?? json({}, 503));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(RevisionActionsHost, { documentId: DOC, role: "student", today: "2026-12-01", port: { send: null, returnForRevision: null } }));
    });
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === t.compareOpen)!;
    await act(async () => { button.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    return document.querySelector("dialog")?.textContent ?? "";
  };
  const url = (u: string, tail: string) => u.includes(`/works/${DOC}/${tail}`);

  it("shows the round and the versions when both reads succeed", async () => {
    const text = await open((u) => url(u, "submitted-round") ? json(ROUND) : url(u, "versions") ? json(VERSIONS) : null);
    expect(text).toContain("Izmišljeni dodani odlomak.");
    expect(text).not.toContain(t.waitsForServer);
  });

  it("says it waits for the server on a 403, not that there are no changes", async () => {
    const text = await open((u) => (url(u, "submitted-round") || url(u, "versions")) ? json({}, 403) : null);
    expect(text).toContain(t.waitsForServer);
    expect(text).not.toContain(t.compareUnavailable);
    expect(text).not.toContain("Tekst je isti");
  });

  it("says it is unavailable, with a retry, on a failed read", async () => {
    const text = await open((u) => (url(u, "submitted-round") || url(u, "versions")) ? json({}, 503) : null);
    expect(text).toContain(t.compareUnavailable);
    expect(text).not.toContain(t.waitsForServer);
    expect(text).toContain(t.retry);
  });
});
