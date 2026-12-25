// The way from a line of "Za razgovor" to its change. Invented filler text only.
import { expect, it } from "vitest";

import type { ParagraphHistoryEntry, ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { recordPlaces } from "./change-at";

/** The sources of the fourth format of the record come through the player as they are, though its type does not name them. */
type Source = ReplayPlayerChange["source"] | "import" | "ai-transfer";
const at = (n: number) => ({ from: `2026-11-0${n}T10:00:00.000Z`, to: `2026-11-0${n}T10:05:00.000Z` });
/** Every change as [segment, source, inserted]. */
function places(changes: readonly (readonly [number, Source, string])[]) {
  const history = changes.map(([, source, inserted], i): ParagraphHistoryEntry => ({ entry: "change", index: i + 1, kind: "insert", source: source as ReplayPlayerChange["source"], before: "", after: inserted, removed: "", inserted }));
  const entries = changes.map(([segment, source], i): ReplayPlayerEntry => ({ entry: "change", change: { index: i + 1, kind: "insert", source: source as ReplayPlayerChange["source"], evidenceKind: "observed", blockIds: ["a"], segment } }));
  return recordPlaces({ entries, paragraphHistory: () => history }, [at(2), at(3)]);
}

const find = (changes: Parameters<typeof places>[0]) => places(changes).event;

it("finds the paste of the given length in its own segment, counted in code points", () => {
  const look = find([[0, "paste", "riba"], [1, "editor", "more"], [1, "paste", "😀more"], [1, "drop", "školjka"]]);
  expect(look({ kind: "paste", ...at(3), characters: 5 })).toBe(3);
  expect(look({ kind: "paste", ...at(3), characters: 7 })).toBe(4);
});

it("names the only paste of the segment when the length differs, and none of several", () => {
  expect(find([[0, "editor", "more"], [0, "paste", "riba"]])({ kind: "paste", ...at(2), characters: 9 })).toBe(2);
  expect(find([[0, "paste", "riba"], [0, "paste", "školjka"]])({ kind: "paste", ...at(2), characters: 9 })).toBeNull();
});

it("tells an import from the assistant's text, and typing is neither", () => {
  const look = find([[0, "editor", "more"], [0, "ai-transfer", "riba"], [0, "import", "školjka"]]);
  expect([look({ kind: "import", ...at(2) }), look({ kind: "assistant", ...at(2) })]).toEqual([3, 2]);
  expect(find([[0, "editor", "more"]])({ kind: "import", ...at(2) })).toBeNull();
});

it("finds nothing for minutes the record does not have", () => {
  expect(find([[0, "paste", "riba"]])({ kind: "paste", from: at(2).from, to: at(3).to, characters: 4 })).toBeNull();
});

it("leads a part of a paragraph to the first change that put its text in that way", () => {
  const { paragraph } = places([[0, "editor", ""], [0, "keyless-input", "more"], [0, "paste", "riba"], [1, "drop", "školjka"], [1, "unattributed", "val"], [1, "import", "sidro"]]);
  expect((["type", "paste", "other", "import", "none"] as const).map((way) => paragraph("a", way))).toEqual([2, 3, 5, 6, 2]);
  expect(paragraph("a", "assistant")).toBeNull();
});
