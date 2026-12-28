// R-54, R-43: every piece of the finished text is traced to the change that brought it, through splits, joins, undo and breaks.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { changesWith, lineageOf, type TextLineage } from "./text-lineage";
import type { Histories } from "./video";

type Step = readonly [id: string, before: string | null, after: string | null, extra?: object] | "gap";
/** Changes 1 to N; one change may touch more paragraphs. */
function record(...changes: readonly (Step | readonly Step[])[]): Histories {
  const histories = new Map<string, ParagraphHistoryEntry[]>();
  changes.forEach((change, i) => {
    for (const step of (typeof change === "string" || typeof change[0] === "string" || change[0] === null ? [change] : change) as readonly Step[]) {
      if (step === "gap") continue;
      const [id, before, after, extra] = step;
      const own = histories.get(id) ?? [];
      own.push({ entry: "change", index: i + 1, kind: "insert", source: "editor", before, after, removed: "", inserted: "", ...extra } as ParagraphHistoryEntry);
      histories.set(id, own);
    }
  });
  return histories;
}
/** The text of a paragraph as "change:text" pieces. */
function pieces(lineage: TextLineage, id: string, text: string): string[] {
  const writers = lineage.writers.get(id) ?? [];
  expect(writers).toHaveLength(text.length);
  const out: string[] = [];
  let from = 0;
  for (let i = 1; i <= text.length; i++) if (i === text.length || writers[i] !== writers[from]) { out.push(`${writers[from]}:${text.slice(from, i)}`); from = i; }
  return out;
}

describe("where the finished text came in", () => {
  it("keeps the writer of every piece, and says which change left nothing", () => {
    const lineage = lineageOf(record(
      ["a", null, "Prva misao"], ["a", "Prva misao", "Prva loša misao"], ["a", "Prva loša misao", "Prva misao"], ["a", "Prva misao", "Prva misao."], ["a", "Prva misao.", "Prva misao.", { kind: "format" }],
    ), 5);
    expect(pieces(lineage, "a", "Prva misao.")).toEqual(["1:Prva misao", "4:."]);
    expect(changesWith(lineage, "kept")).toEqual([1, 4]);
    expect(changesWith(lineage, "discarded")).toEqual([2]);
    expect(changesWith(lineage, "none")).toEqual([3, 5]);
  });

  it("answers for the moment asked, not for the end", () => {
    const histories = record(["a", null, "Staro"], ["a", "Staro", "Novo ime"]);
    expect(changesWith(lineageOf(histories, 1), "kept")).toEqual([1]);
    expect(lineageOf(histories, 1).fates.has(2)).toBe(false);
  });

  it("does not call a split or a join new text", () => {
    const lineage = lineageOf(record(
      ["a", null, "Jedan dva"],
      [["a", "Jedan dva", "Jedan"], ["b", null, " dva"]],
      ["b", " dva", " dva tri"],
      [["a", "Jedan", "Jedan dva tri"], ["b", " dva tri", null]],
    ), 4);
    expect(pieces(lineage, "a", "Jedan dva tri")).toEqual(["1:Jedan dva", "3: tri"]);
    expect(lineage.writers.has("b")).toBe(false);
    expect(changesWith(lineage, "none")).toEqual([2, 4]);
  });

  it("keeps the end of a paragraph a longer paste was put into", () => {
    const lineage = lineageOf(record(["a", null, "Početak kraj"], [["a", "Početak kraj", "Početak umetak"], ["b", null, "drugi kraj"]]), 2);
    expect(pieces(lineage, "a", "Početak umetak")).toEqual(["1:Početak ", "2:umetak"]);
    expect(pieces(lineage, "b", "drugi kraj")).toEqual(["2:drugi ", "1:kraj"]);
  });

  it("gives text brought back by undo or by an earlier version to the change that wrote it", () => {
    for (const extra of [{ source: "unattributed" }, { restore: { revision: 3, restoredFromRevision: 1 } }]) {
      const lineage = lineageOf(record(["a", null, "Dobar tekst"], ["a", "Dobar tekst", null], ["a", null, "Dobar tekst", extra]), 3);
      expect(pieces(lineage, "a", "Dobar tekst")).toEqual(["1:Dobar tekst"]);
      expect(changesWith(lineage, "kept")).toEqual([1, 3]);
      expect(changesWith(lineage, "discarded")).toEqual([]);
    }
    // The same words typed again are written again.
    expect(changesWith(lineageOf(record(["a", null, "Isto"], ["a", "Isto", null], ["a", null, "Isto"]), 3), "discarded")).toEqual([1]);
  });

  it("discards a return once its text is gone, even if a later return brings it back", () => {
    for (const extra of [{ source: "unattributed" }, { restore: { revision: 3, restoredFromRevision: 1 } }]) {
      const history = record(
        ["a", null, "A"], ["a", "A", null], ["a", null, "A", extra], ["a", "A", null],
        ["a", null, "B"], ["a", "B", "A", { restore: { revision: 6, restoredFromRevision: 1 } }],
      );
      const gone = lineageOf(history, 5);
      expect(changesWith(gone, "kept")).toEqual([5]);
      expect(changesWith(gone, "discarded")).toEqual([1, 3]);
      const again = lineageOf(history, 6);
      expect(changesWith(again, "kept")).toEqual([1, 6]);
      expect(changesWith(again, "discarded")).toEqual([3, 5]);
      expect(pieces(again, "a", "A")).toEqual(["1:A"]);
      expect([...again.brought.keys()]).toEqual([1, 5]);
    }
  });

  it("tracks only the restored part through a split, even when its original change still stands", () => {
    const history = record(
      ["a", null, "ABC"], ["a", "ABC", "A"], ["a", "A", "ABC", { source: "unattributed" }],
      [["a", "ABC", "A"], ["b", null, "BC"]], ["b", "BC", "B"], ["b", "B", null],
    );
    expect(changesWith(lineageOf(history, 5), "kept")).toEqual([1, 3]);
    const gone = lineageOf(history, 6);
    expect(changesWith(gone, "kept")).toEqual([1]);
    expect(changesWith(gone, "discarded")).toEqual([3]);
  });

  it("names no change for text that came in before the record or inside a break of it", () => {
    const lineage = lineageOf(record(["a", "Prije zapisa", "Prije zapisa i"], ["a", "Prije zapisa i rupa", "Prije zapisa i rupa."]), 2);
    expect(pieces(lineage, "a", "Prije zapisa i rupa.")).toEqual(["0:Prije zapisa", "1: i", "0: rupa", "2:."]);
  });

  it("never parts the two halves of one character", () => {
    const lineage = lineageOf(record(["a", null, "x😀"], ["a", "x😀", "x😁"], ["a", "x😁", "x𝟀😁"]), 3);
    const text = "x𝟀😁", writers = lineage.writers.get("a")!;
    for (let i = 1; i < text.length; i++) if (/[\uDC00-\uDFFF]/.test(text[i]!)) expect(writers[i]).toBe(writers[i - 1]);
  });

  it("follows a record of twenty thousand changes well within the time of a test", () => {
    const steps: Step[] = [], texts = new Map<string, string>();
    for (let i = 0; i < 20_000; i++) {
      const id = `p${Math.floor(i / 800)}`, text = texts.get(id) ?? "";
      const next = i % 7 === 6 ? text.slice(0, -1) : `${text}${"abcč "[i % 5]}`;
      steps.push([id, text, next]);
      texts.set(id, next);
    }
    const lineage = lineageOf(record(...steps), steps.length);
    for (const [id, text] of texts) expect(lineage.writers.get(id)).toHaveLength(text.length);
  });
});
