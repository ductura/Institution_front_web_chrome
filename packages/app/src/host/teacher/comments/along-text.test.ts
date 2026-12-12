// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import type { CommentThread } from "@/client/comments";
import type { PlacedThread } from "@/components/teacher/TeacherComments";

import { alongText, ALONG_WIDE, bandsOf, type Band } from "./along-text";

const thread = (id: string, number: number): CommentThread => ({ id, number, state: "open", anchor: null, revision: null, comments: [] });
const at = (id: string, nodeId: string | null, start = 0): PlacedThread => ({
  thread: thread(id, Number(id.slice(1))), range: nodeId === null ? null : { nodeId: nodeId as never, start, end: start + 3 }, pending: false,
});
const BANDS: Record<string, Band> = {
  above: { top: -300, bottom: -100 },
  first: { top: 120, bottom: 200 },
  second: { top: 260, bottom: 400 },
  edge: { top: 798, bottom: 900 },
  below: { top: 1200, bottom: 1300 },
};
const bandOf = (id: string) => BANDS[id] ?? null;
const VIEW: Band = { top: 0, bottom: 800 };
const ids = (list: PlacedThread[]) => list.map((p) => p.thread.id);

describe("alongText (ED-131, „Uz tekst”)", () => {
  it("keeps the threads whose paragraph is on screen, in text order", () => {
    const placed = [at("t1", "second"), at("t2", "below"), at("t3", "first"), at("t4", "above")];
    expect(ids(alongText(placed, bandOf, VIEW))).toEqual(["t3", "t1"]);
  });

  it("orders threads of one paragraph by their place in it", () => {
    const placed = [at("t1", "first", 40), at("t2", "first", 5), at("t3", "first", 40)];
    expect(ids(alongText(placed, bandOf, VIEW))).toEqual(["t2", "t1", "t3"]);
  });

  it("leaves out a thread not placed in the text and one whose paragraph is not drawn", () => {
    const placed = [at("t1", null), at("t2", "gone"), at("t3", "second")];
    expect(ids(alongText(placed, bandOf, VIEW))).toEqual(["t3"]);
  });

  it("does not count a paragraph that shows only at the very edge of the screen", () => {
    expect(ids(alongText([at("t1", "edge")], bandOf, VIEW))).toEqual([]);
    expect(ids(alongText([at("t1", "edge")], bandOf, { top: 0, bottom: 803 }))).toEqual(["t1"]);
  });
});

describe("bandsOf (one read of the text per tick)", () => {
  it("looks the paragraphs up once for 100 threads over 500 nodes", () => {
    const root = document.createElement("div");
    for (let i = 0; i < 500; i++) {
      const p = root.appendChild(document.createElement("p"));
      p.setAttribute("data-node-id", `n${i}`);
      p.getBoundingClientRect = () => ({ top: 100 + i * 10, bottom: 108 + i * 10 }) as DOMRect;
    }
    const spy = vi.spyOn(root, "querySelectorAll");
    const placed = Array.from({ length: 100 }, (_, i) => at(`t${i}`, `n${i * 5}`));
    const listed = alongText(placed, bandsOf(root), { top: 0, bottom: 100000 });
    expect(listed).toHaveLength(100);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(bandsOf(root)("missing")).toBeNull();
  });
});

describe("ALONG_WIDE", () => {
  it("starts at the two-column breakpoint of the page CSS, 1050 px", () => {
    expect(ALONG_WIDE).toBe("(min-width: 1050px)");
    for (const css of ["../n06/frame.module.css", "../n07/work-page.module.css"]) {
      expect(readFileSync(new URL(css, import.meta.url), "utf8")).toContain("@media (min-width: 1050px)");
    }
  });
});
