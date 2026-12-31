import { describe, expect, it } from "vitest";

import type { CommentThread } from "@/client/comments";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";

import { reachedRevision, stepComments } from "./replay-comments";

const node = (text: string) => ({ id: "a", type: "paragraph", children: [{ type: "text", text, marks: [] }] }) as unknown as DocumentNodeV3;
const thread = (number: number, revision: number | null, quote: string, start = 0, deleted = false) => ({
  id: `t${number}`, number, revision,
  anchor: { nodeId: "a", quote, prefix: "", suffix: "", startHint: start, endHint: start + quote.length },
  comments: [{ id: `c${number}`, role: "teacher", body: "Ogledni komentar.", deletedWindow: deleted ? "x" : null }],
}) as unknown as CommentThread;
const entry = (index: number, segment: number) => ({ entry: "change", change: { index, segment } }) as unknown as ReplayPlayerEntry;

describe("R-74 comments of a shown step", () => {
  it("reaches a revision only at the last step of its segment", () => {
    const entries = [entry(1, 0), entry(2, 0), entry(3, 1), entry(4, 1)];
    expect([1, 2, 3, 4].map(step => reachedRevision(entries, step))).toEqual([0, 1, 1, 2]);
    expect(reachedRevision(entries, 0)).toBe(0);
  });

  it("marks only an exact place and says of the others that the place is unknown", () => {
    const { ranges, rows } = stepComments(
      [thread(3, null, "Ogledni"), thread(1, 1, "Ogledni"), thread(2, 1, "nema"), thread(4, 2, "Ogledni"), thread(5, 1, "Ogledni", 0, true)],
      [node("Ogledni tekst.")], 1);
    expect(rows.map(row => [row.thread.number, row.placed])).toEqual([[1, true], [2, false], [3, false]]);
    expect(ranges.get("a")).toEqual([{ from: 0, to: 7 }]);
  });

  it("joins ranges that cross", () => {
    const { ranges } = stepComments([thread(1, 1, "Ogledni tekst"), thread(2, 1, "tekst.", 8)], [node("Ogledni tekst.")], 1);
    expect(ranges.get("a")).toEqual([{ from: 0, to: 14 }]);
  });
});
