// @vitest-environment jsdom
// ED-POB-57: the filter "Traži odgovor" and the view remembered per work.
// Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { CommentsPanel } from "./CommentsPanel";
import { fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import { openMore, pickMore } from "./more-window.test-utils";
import { readCommentView, writeCommentView } from "./view-memory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("remembered comment view (ED-POB-57)", () => {
  let root: Root | undefined;
  const unmount = () => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; };
  afterEach(() => { unmount(); window.localStorage.clear(); });

  const mount = async (workId: string) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId, role: "student", port: fakeCommentsPort(), selection: () => null, docSize: () => 100, onJump: () => {} }));
    });
    return host;
  };
  const cards = (host: HTMLElement) => host.querySelectorAll("li[data-cid]").length;

  it("keeps the picked view for the same work only, and shows everything again on request", async () => {
    let host = await mount("w");
    const all = cards(host);
    await openMore();
    await pickMore(t.moreWindow.turn, "unanswered");
    const picked = cards(host);
    expect(picked).toBeLessThan(all);
    unmount();

    host = await mount("w");
    expect(cards(host)).toBe(picked);
    expect(host.textContent).toContain(t.filters.active);
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === t.filters.showAll)!.click(); });
    expect(cards(host)).toBe(all);
    expect(window.localStorage.getItem("ductura.comments.view:w")).toBeNull();
    unmount();

    writeCommentView("w", { turn: "unanswered", kind: null });
    host = await mount("other");
    expect(cards(host)).toBe(all);
    expect(host.textContent).not.toContain(t.filters.active);
  });

  it("does not restore views that count from a moment, and ignores what it cannot read", () => {
    writeCommentView("w", { turn: "new", kind: "q" });
    expect(readCommentView("w")).toEqual({ turn: null, kind: "q" });
    window.localStorage.setItem("ductura.comments.view:w", "{");
    expect(readCommentView("w")).toEqual({ turn: null, kind: null });
  });
});
