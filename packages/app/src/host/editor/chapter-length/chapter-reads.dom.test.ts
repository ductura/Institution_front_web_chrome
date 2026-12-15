// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { ChapterReads, chapterReadsFor } from "./chapter-reads";
import type { ChapterTargets } from "./chapter-length";
import { useChapterTargets } from "./use-chapter-targets";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const targets = (min: number): ChapterTargets => new Map([["intro", { min, max: null }]]);

function Panel() {
  const ranges = useChapterTargets(true);
  return h("span", null, ranges.get("intro")?.min ?? "-");
}

describe("chapter requirements of one open work", () => {
  it.each(["empty", "offline"])("does not redraw the panels on an initial %s result", async (result) => {
    const root = createRoot(document.createElement("div"));
    const previous = location.href;
    const rendered = vi.fn();
    const read = vi.fn(async () => {
      if (result === "offline") throw new Error("offline");
      return new Map();
    });
    function Section() {
      const current = useChapterTargets(true);
      rendered(current.size);
      return null;
    }
    try {
      history.replaceState(null, "", "/aplikacija/student/radni-prostor/" + id);
      await act(async () => {
        root.render(h(ChapterReads.Provider, { value: chapterReadsFor(id, read) }, h(Section), h(Section), h(Section)));
      });
      expect(read).toHaveBeenCalledTimes(1);
      expect(rendered.mock.calls).toEqual([[0], [0], [0]]);
    } finally {
      act(() => root.unmount());
      history.replaceState(null, "", previous);
    }
  });

  it("shares a pending read across panels and ignores a late answer from the previous editor", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const previous = location.href;
    const render = (read: ReturnType<typeof chapterReadsFor>) =>
      root.render(h(ChapterReads.Provider, { value: read }, h(Panel), h(Panel), h(Panel)));
    try {
      history.replaceState(null, "", "/aplikacija/student/radni-prostor/" + id);
      let finish!: (value: ChapterTargets) => void;
      const slow = vi.fn(() => new Promise<ChapterTargets>((resolve) => { finish = resolve; }));
      await act(async () => render(chapterReadsFor(id, slow)));
      expect(slow).toHaveBeenCalledTimes(1);
      expect(host.textContent).toBe("---");

      history.replaceState(null, "", "/aplikacija/student/radni-prostor/" + other);
      const next = vi.fn(async () => targets(7));
      await act(async () => render(chapterReadsFor(other, next)));
      expect(next.mock.calls).toEqual([[other]]);
      expect(host.textContent).toBe("777");
      await act(async () => finish(targets(1)));
      expect(host.textContent).toBe("777");
    } finally {
      act(() => root.unmount());
      history.replaceState(null, "", previous);
    }
  });

  it("keeps editors and assignments separate and retries after failure and success", async () => {
    const read = vi.fn(async (_id: string) => targets(3)).mockRejectedValueOnce(new Error("offline"));
    const first = chapterReadsFor(id, read);
    const second = chapterReadsFor(id, read);
    const failed = first(id);
    expect(first(id)).toBe(failed);
    await Promise.all([expect(failed).rejects.toThrow("offline"), second(id), first(other)]);
    expect(read.mock.calls).toEqual([[id], [id], [other]]);
    expect(await first(id)).toEqual(targets(3));
    expect(await first(id)).toEqual(targets(3));
    expect(read).toHaveBeenCalledTimes(5);
  });
});
