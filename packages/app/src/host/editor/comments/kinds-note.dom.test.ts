// @vitest-environment jsdom
// ED-CIJELI D43: the comments route records no kind, so choosing a kind filter says so instead of showing an empty list.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsHost } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { ORIGIN, fakeRoute } from "./fake-route.test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("kind filter without server kinds (ED-CIJELI D43)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); vi.unstubAllGlobals(); });

  it("shows the honest note once a kind is chosen", async () => {
    // A visit before the mentor's last thread makes one comment new, which is what shows the filters.
    localStorage.setItem("ductura.comments.seen.doc-demo-1", String(Date.parse("2026-11-20T10:07:00.000Z")));
    const route = fakeRoute();
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/rad/x` });
    vi.stubGlobal("fetch", route.fetchImpl as typeof fetch);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: "doc-demo-1", session: null, submitted: false })); });
    expect(host.textContent).not.toContain(t.kindsNote);
    const chip = [...host.querySelectorAll("button")].find((b) => b.textContent === t.kinds.must) as HTMLButtonElement | undefined;
    expect(chip).toBeDefined();
    await act(async () => { chip?.click(); });
    expect(host.textContent).toContain(t.kindsNote);
  });
});
