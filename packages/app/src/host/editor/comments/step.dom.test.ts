// @vitest-environment jsdom
// F4-EDI-R20: "Prethodni / Sljedeći komentar" in the Comments card. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsPanel, requestCommentStep } from "./CommentsPanel";
import { FAKE_COMMENTS, fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import { pickMore, pressMore } from "./more-window.test-utils";
import type { Place } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("previous / next comment", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; window.localStorage.clear(); });

  const mount = async (comments = FAKE_COMMENTS, seen = 0, activeId: string | null = null, readSubmissionAt?: () => Promise<number | null>) => {
    const jumps: Place[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", seen, activeId, readSubmissionAt, port: fakeCommentsPort(comments), selection: () => null, docSize: () => 100, onJump: (p: Place) => { jumps.push(p); } }));
    });
    return { host, jumps };
  };
  const press = async (label: string) => { await act(async () => { ([...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement).click(); }); };
  const active = () => document.querySelector("li[data-cid][class*=active]")?.getAttribute("data-cid") ?? null;

  it("walks the shown comments in order, wraps around and jumps to each place", async () => {
    const { host, jumps } = await mount();
    expect(host.textContent).toContain(t.stepNone(3));
    await press(t.nextComment);
    expect(jumps.map((p) => p.quote)).toEqual([FAKE_COMMENTS[0]!.place.quote]);
    expect(host.textContent).toContain(t.stepAt(1, 3));
    await press(t.nextComment);
    await press(t.nextComment);
    expect(host.textContent).toContain(t.stepAt(3, 3));
    await press(t.nextComment);
    expect(host.textContent).toContain(t.stepAt(1, 3));
    await press(t.prevComment);
    expect(host.textContent).toContain(t.stepAt(3, 3));
    expect(jumps.at(-1)!.quote).toBe(FAKE_COMMENTS[2]!.place.quote);
  });

  it("previous from the start goes to the last comment", async () => {
    const { host } = await mount();
    await press(t.prevComment);
    expect(host.textContent).toContain(t.stepAt(3, 3));
  });

  it("does not jump to a place that is gone, and offers no stepping for one comment", async () => {
    const lost = FAKE_COMMENTS.map((c, i) => (i === 0 ? { ...c, place: { ...c.place, lost: true } } : c));
    const { jumps } = await mount(lost);
    await press(t.nextComment);
    expect(jumps).toEqual([]);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const one = await mount([FAKE_COMMENTS[0]!]);
    expect(one.host.textContent).not.toContain(t.nextComment);
  });

  it.each(["new", "submission"])("steps in both directions through %s feedback, past a visible old card", async (filter) => {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
    const [old, recent, replied] = [FAKE_COMMENTS[0]!, FAKE_COMMENTS[1]!, FAKE_COMMENTS[2]!] as const;
    const { host, jumps } = await mount([old, recent, {
      ...replied, replies: [{ id: "r2", role: "teacher", text: "Još jedna napomena.", ts: 2100 }],
    }], filter === "new" ? 1500 : 5000, old.id, async () => 1500);
    await pickMore(t.moreWindow.turn, filter);
    expect(host.querySelectorAll("li[data-cid]")).toHaveLength(3);
    await press(t.prevComment);
    expect(host.textContent).toContain(t.stepAt(2, 2));
    await press(t.nextComment);
    await press(t.prevComment);
    await press(t.nextWaiting);
    expect(jumps).toEqual([replied.place, recent.place, replied.place, recent.place]);

    // The old card remains visible even when the kind filter excludes all new threads.
    await pickMore(t.moreWindow.kind, "must");
    expect(host.querySelectorAll("li[data-cid]")).toHaveLength(1);
    await act(async () => { requestCommentStep(1); });
    await act(async () => { requestCommentStep(-1); });
    expect(jumps).toHaveLength(4);
  });

  it("a newly published comment stays in the list and joins the stepping", async () => {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const sel = () => ({ from: 5, to: 20, quote: "Ogledni označeni tekst.", at: Date.now(), sameParagraph: true });
    await act(async () => {
      root?.render(h(CommentsPanel, { workId: "w", role: "student", port: fakeCommentsPort(), selection: sel, docSize: () => 100, onJump: () => {} }));
    });
    await pressMore(t.newTitle);
    const field = document.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      set.call(field, "Ogledni novi komentar.");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(t.publish);
    expect(host.querySelectorAll("li[data-cid]").length).toBe(4);
    expect(host.textContent).toContain("Ogledni novi komentar.");
    expect(host.textContent).toContain(t.stepNone(4));
    await press(t.prevComment);
    expect(host.textContent).toContain(t.stepAt(4, 4));
    expect(active()).not.toBeNull();
  });
});
