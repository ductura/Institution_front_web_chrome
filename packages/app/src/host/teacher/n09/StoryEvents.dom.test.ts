// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { StoryEvents } from "./StoryEvents";
import { storyEvents } from "./story-events";
import { chronologyMessages as t } from "./story-events.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const step = (index: number, segment = 0): ReplayPlayerEntry => ({
  entry: "change", change: { index, segment, blockIds: [], kind: "insert", source: "editor" },
});
const item = { source: "private", index: 1, original: 2, number: 1, added: true };
const citation = {
  sourceId: item.source, locator: null, via: null, rq: null, paragraphId: null, blockId: "box", beforeCount: 2, afterCount: 1,
};

it("keeps the terminal gap without a link and treats a citation decrease separately from source removal", () => {
  const rows = storyEvents([step(1), { entry: "gap", beforeIndex: 2, gap: "not_resumed" }],
    [{ ...item, added: false, citation }, { ...item, added: false }], new Set([2]));
  expect(rows.map(r => r.index)).toEqual([1, 1, null]);
  expect(rows[0]!.note).toContain("prije promjene 2, poslije 1");
  expect(rows[0]!.note).toContain(t.uncertain);
  expect(rows[1]!.label).toContain("uklonjen");
  expect(JSON.stringify(rows)).not.toContain("private");
});

it("links a confirmed submission after its own changes without exposing another attempt or a stale position", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const event = { kind: "submission" as const, attempt: 9, documentId: "d", submissionId: "s", revision: 1 };
  const props: Parameters<typeof StoryEvents>[0] = {
    record: { entries: [step(1), step(2), step(3, 1)], total: 3, end: "complete" },
    entries: [step(1), step(2, 1)], shownOf: n => n < 3 ? 1 : 2, sources: [item],
    submissions: [event], sent: new Map([[1, 9]]), documentId: "d", current: () => true, onOpen: vi.fn(),
  };
  const show = (patch: Partial<typeof props>) => act(() => root.render(h(StoryEvents, { ...props, ...patch })));
  const button = () => host.querySelectorAll("button")[1]!;
  try {
    let current = true;
    show({ current: () => current });
    const details = host.querySelector("details")!;
    act(() => { details.open = true; details.dispatchEvent(new Event("toggle")); });
    expect(host.querySelector("button")!.textContent).toContain("dodan");
    expect(button().textContent).toBe(t.submission(1));
    act(() => button().click());
    expect(props.onOpen).toHaveBeenCalledWith(button(), 1);
    for (const patch of [
      { documentId: "other" }, { submissions: [] }, { sent: new Map() },
      { submissions: [event, { ...event, kind: "withdrawal" as const }] },
      { shownOf: () => 1 }, { record: { ...props.record, end: "stopped" as const } },
    ]) {
      show(patch);
      expect(host.querySelectorAll("button")).toHaveLength(1);
      expect(host.textContent).not.toContain(t.submission(1));
    }
    show({ current: () => current });
    current = false;
    act(() => button().click());
    expect(props.onOpen).toHaveBeenCalledTimes(1);
    expect(host.textContent).toBe("");
    show({});
    expect(host.textContent).toBe("");
  } finally { act(() => root.unmount()); }
});
