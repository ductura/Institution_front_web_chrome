import { expect, it } from "vitest";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { milestones } from "./milestone-events";

const step = (index: number, suggested = false): ReplayPlayerEntry => ({
  entry: "change", change: {
    index, kind: "insert", source: "editor", blockIds: ["a"], segment: 0, evidenceKind: "observed",
    ...(suggested && { suggestion: { beforeRevision: 1, authorRole: "teacher" as const } }),
  },
});
const text = new Map([[1, { inserted: " " }], [2, { inserted: "Početak." }]]);
const first = { kind: "submission" as const, attempt: 1, submissionId: "a", revision: 1 };

it("orders confirmed events by step and never infers finality or a revision from a comment", () => {
  expect(milestones([step(1), step(2), step(3, true), step(4, true)], text,
    new Map([[4, 2], [2, 1]]), [first, { ...first, attempt: 2, submissionId: "b", revision: 3 }], true))
    .toEqual([{ kind: "text", index: 2 }, { kind: "first", index: 2 }, { kind: "suggestion", index: 3 }, { kind: "submission", index: 4 }]);
});

it("does not claim a first text after a gap or with a pre-existing text", () => {
  expect(milestones([{ entry: "gap", gap: "starts_later", beforeIndex: 2 }, step(2)], text, new Map(), [], true)).toEqual([]);
  expect(milestones([step(2)], text, new Map(), [], false)).toEqual([]);
});

it("distinguishes a pinned revision from a first attempt and leaves withdrawn submissions out", () => {
  expect(milestones([step(1)], text, new Map([[1, 1]]), [], true)).toEqual([{ kind: "submission", index: 1 }]);
  expect(milestones([step(1)], text, new Map(), [first, { ...first, kind: "withdrawal" }], true)).toEqual([]);
});
