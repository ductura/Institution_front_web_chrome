// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { CommentThread } from "@/client/comments";
import { ReviewAnchors } from "./ReviewAnchors";
import { commentRevisions, reviewAnchors } from "./review-anchors";
import { reviewText, type ReviewList } from "./review-list";
import { reviewListMessages as t } from "./review-list.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const thread = { id: "private-thread", revision: 1, comments: ["first", "reply"].map(id =>
  ({ id, body: "private-body", deletedWindow: null })) } as unknown as CommentThread;
const timings = thread.comments.map(({ id }, index) => ({ threadId: thread.id, commentId: id, revision: index + 1 }));
const entries = [1, 2, 3, 4].map(index => ({ entry: "change" as const, change: {
  index, segment: index - 1, sequence: index, source: "editor" as const, kind: "insert" as const, blockIds: ["private-block"],
} }));
const record = { entries, end: "complete" as const, total: entries.length };
const source = { number: 7, source: "private-source", added: true };
const sources = [{ ...source, index: 1, number: 8 }, { ...source, index: 2 },
  { ...source, index: 3, citation: { locator: "private-locator" } }, { ...source, index: 4, added: false }];

function example(role: "student" | "teacher") {
  const revisions = commentRevisions(role, [thread], timings);
  const items = reviewAnchors(record, "work", [], revisions, i => i);
  const list: ReviewList = { revisions, role, sources, total: 4,
    kinds: new Map([[1, "type"], [2, "delete"], [3, "replace"], [4, "replace"]]) };
  return { items, list };
}

it.each(["student", "teacher"] as const)("lists only changes after the %s boundary without quoting private data", role => {
  const { items, list } = example(role);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let live = true;
  const current = () => live;
  const show = (value: ReviewList) => act(() => root.render(h(ReviewAnchors, { view: { list: value, items, current }, onPick: vi.fn() })));
  const toggle = () => act(() => host.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click());
  try {
    show(list);
    act(() => host.querySelector("summary")!.click());
    expect(host.querySelector("textarea")).toBeNull();
    toggle();
    const box = host.querySelector("textarea")!;
    expect(box.readOnly).toBe(true);
    expect(box.value).toContain(t.start(role === "student" ? 1 : 2));
    expect(box.value.includes("Izvor 7, dodan, promjena 2")).toBe(role === "student");
    expect(box.value).toContain("Promjene od 3 do 4, Izmjena");
    expect(box.value).toContain("Izvor 7, navod, promjena 3");
    expect(box.value).toContain("Izvor 7, uklonjen, promjena 4");
    expect(box.value).not.toContain("Izvor 8");
    expect(host.innerHTML).not.toContain("private-");
    show({ ...list });
    expect(host.querySelector("textarea")).toBeNull();
    toggle();
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
      expect(host.querySelector("textarea")).toBeNull();
    });
    expect(host.querySelector("textarea")).toBeNull();
    show({ ...list, kinds: new Map() });
    expect(host.querySelector("button[aria-expanded]")).toBeNull();
    show({ ...list, sources: [{ ...source, index: 5 }] });
    expect(host.querySelector("button[aria-expanded]")).toBeNull();
    show(list);
    live = false;
    toggle();
    expect(host.textContent).toBe("");
  } finally { act(() => root.unmount()); host.remove(); }
});

it("never substitutes a submission or an earlier boundary for a missing comment", () => {
  const { items, list } = example("teacher");
  expect(reviewText([], list)).toBeNull();
  expect(reviewText([items[0]!, { index: 4, submission: true, comment: false }], list)).toBeNull();
  expect(reviewText([...items].reverse(), list)).toBeNull();
  expect(reviewText(items, { ...list, kinds: new Map() })).toBeNull();
  expect(reviewText(items, { ...list, sources: [] })).toContain(t.noSources);
  expect(reviewText([items[0]!, { ...items[1]!, index: 4 }], list)).toContain(t.empty);
});
