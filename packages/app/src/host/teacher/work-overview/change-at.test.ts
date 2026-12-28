// The way from a line of "Za razgovor" to its change. Invented filler text only.
import { expect, it } from "vitest";

import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, type V4RecordedEdit, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { segmentSpans } from "./session-mix";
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

const paste = (text: string): V4RecordedEdit => ({ source: "paste", edit: s => s.tr.insertText(text, s.doc.content.size - 1) });

async function verified(events: V4RecordedEdit[]) {
  const built = await buildRecordV4([events]);
  const record = { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!player.ok) throw new Error(player.reason);
  const spans = segmentSpans(record.segments);
  const event = (characters: number) => ({ kind: "paste" as const, ...spans[0]!, characters });
  return { player, spans, event, segments: record.segments, look: changeFinder(player, spans, record.segments) };
}

it("distinguishes plain insertions in one minute using the verified steps, not the visible delta", async () => {
  const { look, event, player, spans, segments } = await verified([
    { source: "drop", edit: s => s.tr.insertText("otok", 1) },
    paste("😀abc"), paste("obala"),
  ]);
  expect(look(event(4))).toBe(2);
  expect(look(event(5))).toBe(3);
  expect(look(event(6))).toBeNull();
  expect(changeFinder(player, spans)(event(4))).toBeNull();
  expect(changeFinder(player, spans, [])(event(4))).toBeNull();
  expect(changeFinder({ ...player, end: "stopped" }, spans, segments)(event(4))).toBeNull();
});

it("never guesses among equal counts, replacements or events made of several steps", async () => {
  for (const other of [
    paste("more"),
    { source: "paste", edit: s => s.tr.insertText("obala", 1, 3) },
    { source: "paste", edit: s => s.tr.insertText("a", 1).insertText("b", 2) },
  ] satisfies V4RecordedEdit[]) {
    const { look, event } = await verified([paste("otok"), other]);
    expect(look(event(4))).toBeNull();
  }
});

it("maps each of twelve paste rows to the raw change and rejects incomplete or resumed records", async () => {
  const events = Array.from({ length: 12 }, (_, i) => paste(String.fromCharCode(65 + i).repeat(201 + i)));
  const { player, event, look, spans, segments } = await verified(events);
  expect(events.map((_, i) => look(event(201 + i)))).toEqual(events.map((_, i) => i + 1));
  const resumed = { ...player, entries: [{ entry: "gap", beforeIndex: 1, gap: "resumed" } as const, ...player.entries] };
  expect(changeFinder(resumed, spans, segments)(event(211))).toBeNull();
  expect(changeFinder({ ...player, entries: player.entries.slice(1) }, spans, segments)(event(211))).toBeNull();
  expect(changeFinder(player, [at(2)], segments)({ ...event(211), ...at(2) })).toBeNull();
});
