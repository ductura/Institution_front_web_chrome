// @vitest-environment jsdom
// ED-CIJELI D38 ("Uz tekst"): a card sits at the line of its mark. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestCommentMore } from "./comment-more";
import { CommentsPanel } from "./CommentsPanel";
import { ORIGIN, fakeRoute } from "./fake-route.test";
import { commentsHr as t } from "./messages.hr";
import { commentsPort } from "./port";
import type { AnchorView } from "../marks/comment-anchors";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const view: AnchorView = {
  domAtPos: () => ({ node: document.body, offset: 0 }),
  coordsAtPos: () => ({ top: 120, bottom: 140, left: 0, right: 10 }),
};

describe("CommentsPanel: Uz tekst (D38)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const mount = async (anchorView?: () => AnchorView | null) => {
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", fakeRoute().fetchImpl);
    const port = commentsPort({ current: () => true, locate: () => ({ from: 3, to: 8 }), anchorFor: () => null });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, {
        workId: "doc-demo-1", role: "student", port, selection: () => null, docSize: () => 100, onJump: () => {}, anchorView,
      }));
    });
    return host;
  };
  // Daniel 18. 12.: "Uz tekst" is a checkbox in the card's "⋯" window (MoreWindow).
  const toggle = async () => {
    if (!document.querySelector("dialog")) await act(async () => { requestCommentMore(); });
    const box = [...document.querySelectorAll<HTMLLabelElement>("dialog label")].find((l) => l.textContent?.startsWith(t.alongside));
    return box!.querySelector("input") as HTMLInputElement;
  };
  const margins = () => [...document.querySelectorAll<HTMLElement>("[data-cid]")].map((c) => c.style.marginTop);

  it("pushes the card with a place down to its mark, and clears it when turned off", async () => {
    await mount(() => view);
    expect((await toggle()).disabled).toBe(false);
    expect(margins().every((m) => m === "")).toBe(true);
    await act(async () => { (await toggle()).click(); });
    expect(margins()).toContain("120px");
    expect((await toggle()).checked).toBe(true);
    await act(async () => { (await toggle()).click(); });
    expect(margins().every((m) => m === "")).toBe(true);
  });

  it("stays disabled without a view of the text, and says why", async () => {
    await mount();
    const box = await toggle();
    expect(box.disabled).toBe(true);
    expect(box.closest("label")!.textContent).toContain(t.alongsideOff);
    await act(async () => { box.click(); });
    expect(margins().every((m) => m === "")).toBe(true);
  });
});
