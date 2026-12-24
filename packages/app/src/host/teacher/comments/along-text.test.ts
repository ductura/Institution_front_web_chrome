import { describe, expect, it } from "vitest";

import type { CommentThread } from "@/client/comments";
import type { PlacedThread } from "@/components/teacher/TeacherComments";

import { ALONG_WIDE, alongText, bandIn, elementsById, type Band } from "./along-text";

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

describe("elementsById and bandIn", () => {
  const stand = (ids: readonly string[]) => {
    const root = { querySelectorAll: () => ids.map((id) => ({ getAttribute: () => id, getBoundingClientRect: () => ({ top: Number(id.slice(1)), bottom: Number(id.slice(1)) + 10 }) })) };
    return root as unknown as HTMLElement;
  };

  it("finds a paragraph by id, the first one when an id repeats, and none that is not drawn", () => {
    const map = elementsById(stand(["p5", "p9", "p5"]));
    expect(map.size).toBe(2);
    expect(bandIn(map, "p9")).toEqual({ top: 9, bottom: 19 });
    expect(bandIn(map, "p7")).toBeNull();
  });

  it("reads the text once for any number of threads (500 paragraphs, 100 comments)", () => {
    const ids = Array.from({ length: 500 }, (_, i) => `p${i}`);
    let reads = 0;
    const root = { querySelectorAll: () => { reads += 1; return stand(ids).querySelectorAll("*"); } } as unknown as HTMLElement;
    const map = elementsById(root);
    const placed = Array.from({ length: 100 }, (_, i) => at(`t${i}`, `p${i * 5}`));
    expect(alongText(placed, (id) => bandIn(map, id), { top: 0, bottom: 5000 })).toHaveLength(100);
    expect(reads).toBe(1);
  });
});

describe("the breakpoint of the text beside the panel", () => {
  it("is the one the layout uses: wide from 1051 px, as the prototype's innerWidth > 1050", async () => {
    const { readFileSync } = await import("node:fs");
    expect(ALONG_WIDE).toBe("(min-width: 1051px)");
    for (const css of ["../n06/frame.module.css", "../../shared/work-page/work-page.module.css"]) {
      const text = readFileSync(new URL(css, import.meta.url), "utf8");
      expect(text).toContain("@media (min-width: 1051px)");
      expect(text).not.toContain("@media (min-width: 1050px)");
    }
  });
});
