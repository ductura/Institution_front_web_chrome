// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { commentAnchor, commentMarkElement, commentTop } from "./comment-anchors";
import type { Comment } from "../comments/model";

const c = (id: string, from: number, to: number, lost = false): Comment => ({
  id, role: "teacher", kind: null, text: "x", place: { from, to, quote: "q", lost }, also: [],
  resolved: false, confirmed: null, round: 1, ts: 0, replies: [], template: null,
});

describe("comment anchors", () => {
  const list = [c("a", 3, 8), c("b", 10, 12, true)];
  it("gives the range of a placed comment only", () => {
    expect(commentAnchor(list, "a")).toEqual({ from: 3, to: 8 });
    expect(commentAnchor(list, "b")).toBeNull();
    expect(commentAnchor(list, "zz")).toBeNull();
  });
  it("finds the mark element and the top", () => {
    document.body.innerHTML = '<p>ab<span class="comment-mark">cd</span></p>';
    const text = document.querySelector(".comment-mark")!.firstChild!;
    const view = { domAtPos: () => ({ node: text, offset: 1 }), coordsAtPos: () => ({ top: 42, bottom: 60, left: 0, right: 5 }) };
    expect(commentMarkElement(view, list, "a")).toBe(document.querySelector(".comment-mark"));
    expect(commentMarkElement(view, list, "b")).toBeNull();
    expect(commentTop(view, list, "a")).toBe(42);
    expect(commentTop(view, list, "b")).toBeNull();
  });
});
