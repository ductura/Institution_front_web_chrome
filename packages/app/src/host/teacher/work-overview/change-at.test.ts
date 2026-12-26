// The way from a line of "Za razgovor" to its change. Invented filler text only.
import { expect, it } from "vitest";

import type { ParagraphHistoryEntry, ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { changeFinder } from "./change-at";

/** The sources of the fourth format of the record come through the player as they are, though its type does not name them. */
type Source = ReplayPlayerChange["source"] | "import" | "ai-transfer";
const at = (n: number) => ({ from: `2026-11-0${n}T10:00:00.000Z`, to: `2026-11-0${n}T10:05:00.000Z` });
/** Every change as [segment, source, inserted]. */
function find(changes: readonly (readonly [number, Source, string])[]) {
  const history = changes.map(([, source, inserted], i): ParagraphHistoryEntry => ({ entry: "change", index: i + 1, kind: "insert", source: source as ReplayPlayerChange["source"], before: "", after: inserted, removed: "", inserted }));
  const entries = changes.map(([segment, source], i): ReplayPlayerEntry => ({ entry: "change", change: { index: i + 1, kind: "insert", source: source as ReplayPlayerChange["source"], evidenceKind: "observed", blockIds: ["a"], segment } }));
  return changeFinder({ entries, paragraphHistory: () => history }, [at(2), at(3)]);
}

it("finds the paste of the given length in its own segment, counted in code points", () => {
  const look = find([[0, "paste", "riba"], [1, "editor", "more"], [1, "paste", "😀more"], [1, "drop", "školjka"]]);
  expect(look({ kind: "paste", ...at(3), characters: 5 })).toBe(3);
  expect(look({ kind: "paste", ...at(3), characters: 7 })).toBeNull();
});

it("does not guess a paste with another length, even when it is the only one", () => {
  expect(find([[0, "editor", "more"], [0, "paste", "riba"]])({ kind: "paste", ...at(2), characters: 9 })).toBeNull();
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

it("falls back to the session for distinct pastes of equal length in the same segment", () => {
  const look = find([[0, "paste", "riba"], [0, "editor", " i "], [0, "paste", "more"]]);
  expect(look({ kind: "paste", ...at(2), characters: 4 })).toBeNull();
});

it("ignores a drop of the requested length and requires a count for a paste", () => {
  const look = find([[0, "drop", "riba"], [0, "paste", "more"]]);
  expect(look({ kind: "paste", ...at(2), characters: 4 })).toBe(2);
  expect(look({ kind: "paste", ...at(2) })).toBeNull();
});

it("never picks a paste by the length of a different replacement's delta", () => {
  // Two pastes of 300 and 400 code points each replace text sharing a prefix of 100.
  // Only the second delta has length 300, but the summary's 300 belongs to the first.
  const look = find([[0, "paste", "a".repeat(200)], [0, "paste", "b".repeat(300)]]);
  expect(look({ kind: "paste", ...at(2), characters: 300 })).toBeNull();
  expect(look({ kind: "paste", ...at(2), characters: 400 })).toBeNull();
});

it("counts a second event even if it has no visible text delta", () => {
  const look = find([[0, "paste", ""], [0, "paste", "more"]]);
  expect(look({ kind: "paste", ...at(2), characters: 4 })).toBeNull();
});

it("does not choose between two imports or two assistant transfers", () => {
  const look = find([[0, "import", "more"], [0, "import", "otok"], [0, "ai-transfer", "a"], [0, "ai-transfer", "b"]]);
  expect(look({ kind: "import", ...at(2) })).toBeNull();
  expect(look({ kind: "assistant", ...at(2) })).toBeNull();
});
