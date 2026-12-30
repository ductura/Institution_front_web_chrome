import { expect, it } from "vitest";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import type { CommentThread } from "@/client/comments";
import { commentRevisions, reviewAnchors } from "./review-anchors";

const comment = (id: string, body: string | null = "privatno") =>
  ({ id, body, deletedWindow: body === null ? "2026-10-01" : null });
const thread = { id: "thread", revision: 1, comments: [comment("a"), comment("b"), comment("c", null)] } as unknown as CommentThread;
const at = (commentId: string, revision: number) => ({ threadId: thread.id, commentId, revision });

it("only the listed opening comment has a known revision for the student", () => {
  expect(commentRevisions("student", [thread], [at("b", 2)])).toEqual([1]);
  expect(commentRevisions("student", [{ ...thread, revision: null }])).toEqual([]);
  expect(commentRevisions("student", [{ ...thread, comments: [...thread.comments].reverse() }])).toEqual([]);
});

it("requires a visible comment and a matching teacher moment without exposing a missing or deleted position", () => {
  expect(commentRevisions("teacher", [thread])).toEqual([]);
  expect(commentRevisions("teacher", [], [at("a", 1)])).toEqual([]);
  expect(commentRevisions("teacher", [thread], [at("b", 0), at("missing", 3), at("a", 4), at("c", 5),
    { ...at("b", 6), threadId: "other" }])).toEqual([]);
  expect(commentRevisions("teacher", [thread], [at("a", 1), at("b", 2)])).toEqual([1, 2]);
});

const change = (index: number, segment: number, missing = false): ReplayPlayerEntry =>
  ({ entry: "change", change: { index, segment, kind: "insert", source: "editor", blockIds: [], ...(missing && { stepsNotReceived: true }) } });
const record = { entries: [change(1, 0), change(2, 0), change(3, 1), change(4, 3)], total: 4, end: "complete" as const };
const sent = { kind: "submission" as const, attempt: 1, documentId: "d", submissionId: "s", revision: 1 };
const map = (i: number) => Math.max(1, i - 1);

it("uses the last shown change of a revision and never rounds a missing revision or a merged boundary", () => {
  expect(reviewAnchors(record, "d", [sent], [0, 1, 2, 3, 4, 5], map)).toEqual([
    { index: 1, submission: true, comment: true },
    { index: 2, submission: false, comment: true },
    { index: 3, submission: false, comment: true },
  ]);
  expect(reviewAnchors(record, "d", [sent], [], i => i === 3 ? 2 : i)).toEqual([]);
  expect(reviewAnchors(record, "d", [sent], [], () => 0)).toEqual([]);
  expect(reviewAnchors(record, "d", [{ ...sent, documentId: "other" }], [], map)).toEqual([]);
  const { documentId: _removed, ...unbound } = sent;
  expect(reviewAnchors(record, "d", [unbound], [], map)).toEqual([]);
  expect(reviewAnchors(record, "d", [sent, { ...sent, kind: "withdrawal" }], [], map)).toEqual([]);
  expect(reviewAnchors(record, "d", [sent, { ...sent, kind: "withdrawal" },
    { ...sent, attempt: 2, submissionId: "s2" }], [], map)).toEqual([{ index: 1, submission: true, comment: false }]);
});

it("omits anchors when the record is stopped, broken, inconsistent or contains a reported interruption", () => {
  expect(reviewAnchors({ ...record, end: "stopped" }, "d", [sent], [1], map)).toEqual([]);
  for (const entries of [[change(1, 0), change(2, 0, true)], [change(1, 0), change(3, 1)],
    [change(1, 1), change(2, 0)], [{ entry: "gap", gap: "resumed", beforeIndex: 1 } as const, change(1, 0)]]) {
    expect(reviewAnchors({ ...record, total: 2, entries }, "d", [sent], [1], map)).toEqual([]);
  }
});
