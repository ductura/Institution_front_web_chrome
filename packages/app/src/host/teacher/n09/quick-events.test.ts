import { expect, it } from "vitest";
import type { ParagraphHistoryEntry, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { quickEvents } from "./quick-events";

const change = (index: number, patch: Partial<ReplayPlayerChange> = {}): ReplayPlayerChange =>
  ({ index, source: "editor", evidenceKind: "observed", kind: "insert", blockIds: ["a"], segment: 0, ...patch });
const delta = (index: number, inserted: string, removed = ""): ParagraphHistoryEntry =>
  ({ entry: "change", kind: "insert", source: "editor", index, before: removed, after: inserted, inserted, removed });

it("preserves input order and separates sentence endings from structure and formatting", () => {
  const changes = [change(1), change(2), change(3), change(4, { kind: "structure" }), change(5, { kind: "format" })];
  const history: ParagraphHistoryEntry[] = [
    delta(1, "a"), { entry: "gap", beforeIndex: 2, gap: "resumed" }, delta(2, "!” "), delta(3, "\n"),
  ];
  expect(quickEvents(changes, new Map([["a", history]]))).toEqual([
    { index: 2, weight: 2 }, { index: 3, weight: 3 }, { index: 4, weight: 3 }, { index: 5, weight: 1 },
  ]);
});

it("counts supplementary characters once and aggregates deltas across blocks", () => {
  const changes = [change(1), change(2), change(3), change(4), change(5, { source: "drop" })];
  expect(quickEvents(changes, new Map([
    ["b", [delta(2, "", "1234567890"), delta(3, "no", "x")]],
    ["a", [delta(1, "", "🙂".repeat(19)), delta(2, "", "🙂".repeat(10)), delta(3, "v", "y"), delta(4, "Da.", "a")]],
  ]))).toEqual([{ index: 2, weight: 4 }, { index: 3, weight: 4 }, { index: 4, weight: 4 }, { index: 5, weight: 4 }]);
});

it("retains annotations without text and gives each change its strongest weight", () => {
  const changes = [
    change(1, { restore: { revision: 5, restoredFromRevision: 2 }, source: "paste" }),
    change(2, { suggestion: { beforeRevision: 6, authorRole: "teacher" } }),
    change(3, { resolution: { conflictBaseRevision: 7 } }),
    change(4, { source: "paste" }),
  ];
  expect(quickEvents(changes, new Map([["a", [delta(1, "Obnovljeno.")]]]))).toEqual([
    { index: 1, weight: 5 }, { index: 2, weight: 5 }, { index: 3, weight: 5 }, { index: 4, weight: 4 },
  ]);
});

it("emphasises a Studio import once without labelling its continuation as a paste", () => {
  expect(quickEvents([change(1, { studio: "insert" }), change(2, { studio: "continuation" })], new Map()))
    .toEqual([{ index: 1, weight: 5 }]);
});
