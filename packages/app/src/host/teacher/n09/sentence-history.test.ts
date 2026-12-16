import { describe, expect, it } from "vitest";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { sentenceRanges, sentenceTrail } from "./sentence-history";

const edit = (index: number, before: string, after: string, removed: string, inserted: string): ParagraphHistoryEntry =>
  ({ entry: "change", kind: "replace", source: "editor", index, before, after, removed, inserted });

describe("sentence history from verified snapshots", () => {
  it("traces the selected occurrence through an edit before it, without including that edit", () => {
    const initial = "Jedna. Druga.";
    const revised = "Jedna. Jedna.";
    const final = "Nova. Jedna. Jedna.";
    const history = [
      edit(1, "", initial, "", initial),
      edit(2, initial, revised, "Drug", "Jedn"),
      edit(3, revised, final, "", "Nova. "),
    ];
    const trail = sentenceTrail(history, 3, final, sentenceRanges(final)[2]!);
    expect(trail.steps.map((s) => [s.entry.index, s.before, s.after])).toEqual([[1, "", "Druga."], [2, "Druga.", "Jedna."]]);
    expect(trail.partial).toBe(false);
  });

  it("recognises an appended sentence even when punctuation repeats", () => {
    const history = [
      edit(2, "Prva.", "Prva. Druga.", "", " Druga."),
      edit(3, "Prva. Druga.", "Prva. Druga. Treća.", "", " Treća."),
    ];
    const trail = sentenceTrail(history, 3, "Prva. Druga. Treća.", sentenceRanges("Prva. Druga. Treća.")[1]!);
    expect(trail.steps[0]?.after).toBe("Druga.");
    expect(trail.partial).toBe(false);
  });

  it("traces repeated sentences typed in chunks ending in punctuation and a space", () => {
    const sentence = "Obilazak 1: U vrtu smo brojili stabla i pratili rast biljaka.";
    const chunks = (sentence + " ").match(/.{1,3}/gu)!;
    const history: ParagraphHistoryEntry[] = [];
    let text = "";
    for (let i = 0; i < 8; i++) {
      for (const chunk of chunks) {
        history.push(edit(history.length + 1, text, text + chunk, "", chunk));
        text += chunk;
      }
    }
    const ranges = sentenceRanges(text);
    expect(ranges).toHaveLength(8);
    for (const [i, selected] of ranges.entries()) {
      const trail = sentenceTrail(history, history.length, text, selected);
      expect(trail.partial).toBe(false);
      expect(trail.steps.map(step => step.entry.index)).toEqual(chunks.map((_, j) => i * chunks.length + j + 1));
      expect(trail.steps.at(-1)).toMatchObject({ before: sentence.slice(0, -1), after: sentence });
    }
  });

  it("keeps a spanning edit ambiguous if it also added the next sentence", () => {
    const after = "Prva. Druga.";
    const history = [edit(1, "", "Prva", "", "Prva"), edit(2, "Prva", after, "", ". Druga.")];
    expect(sentenceTrail(history, 2, after, sentenceRanges(after)[0]!)).toEqual({ steps: [], partial: true });
  });

  it("respects the selected step and never joins across an evidence gap", () => {
    const history: ParagraphHistoryEntry[] = [
      edit(1, "", "A.", "", "A."),
      { entry: "gap", gap: "resumed", beforeIndex: 2 },
      edit(2, "A.", "B.", "A", "B"),
      edit(3, "B.", "C.", "B", "C"),
    ];
    const trail = sentenceTrail(history, 2, "B.", sentenceRanges("B.")[0]!);
    expect(trail.partial).toBe(true);
    expect(trail.steps.map((s) => s.entry.index)).toEqual([2]);
  });

  it("does not map sentences by their order when rewriting across boundaries", () => {
    const trail = sentenceTrail([edit(1, "X. Y.", "A. B.", "X. Y", "A. B")], 1, "A. B.", sentenceRanges("A. B.")[1]!);
    expect(trail).toEqual({ steps: [], partial: true });
  });

  it("keeps Unicode pairs whole, preserving marks in the step", () => {
    const history: ParagraphHistoryEntry[] = [
      { entry: "change", kind: "replace", source: "editor", index: 1, before: "😃.", after: "🙂.", removed: "😃", inserted: "🙂",
        suggestion: { beforeRevision: 1, authorRole: "teacher" } },
    ];
    const trail = sentenceTrail(history, 1, "🙂.", sentenceRanges("🙂.")[0]!);
    expect(trail.steps[0]).toEqual({ entry: history[0], before: "😃.", after: "🙂." });
  });
});
