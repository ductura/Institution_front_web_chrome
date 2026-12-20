import { describe, expect, it } from "vitest";

import type { HistoryEvent } from "../submission/history/contract";
import type { ReturnItem } from "./contract";
import { feedbackHistory, isEmpty } from "./model";

const sub = (n: number, at: string, afterDeadline = false): HistoryEvent => ({ kind: "submission", id: `e${n}`, attempt: n, submissionId: `s${n}`, revision: n, at, afterDeadline });
const ret = (id: string, at: string, comment = "Dopuni zaključak."): ReturnItem => ({ id, documentId: "d1", comment, dueAt: "2027-02-01T22:59:00.000Z", at });

describe("feedback through the versions", () => {
  it("puts each return after the version it follows, newest version first, feedback in the order it came", () => {
    const h = feedbackHistory(
      [sub(2, "2027-01-20T10:00:00.000Z"), sub(1, "2027-01-10T10:00:00.000Z")],
      [ret("r2", "2027-01-15T10:00:00.000Z", "drugi"), ret("r1", "2027-01-12T10:00:00.000Z", "prvi")],
      { at: "2027-01-25T10:00:00.000Z", feedback: "Dobro razrađeno.", corrected: false },
    );
    expect(h.versions.map((v) => [v.n, v.feedback.map((f) => f.kind === "return" ? f.comment : f.feedback)])).toEqual([[2, ["Dobro razrađeno."]], [1, ["prvi", "drugi"]]]);
    expect(h.beforeFirst).toEqual([]);
  });

  it("keeps feedback sent before any submission apart, and a version without feedback empty", () => {
    const h = feedbackHistory([sub(1, "2027-01-10T10:00:00.000Z")], [ret("r0", "2027-01-05T10:00:00.000Z")], null);
    expect(h.versions[0]?.feedback).toEqual([]);
    expect(h.beforeFirst.map((f) => f.kind)).toEqual(["return"]);
  });

  it("marks a withdrawn submission and one after the deadline", () => {
    const h = feedbackHistory([sub(1, "2027-01-10T10:00:00.000Z", true), { kind: "withdrawal", id: "w1", attempt: 1, submissionId: "s1", revision: 1, at: "2027-01-11T10:00:00.000Z", receipt: null }], [], null);
    expect(h.versions).toEqual([{ n: 1, submittedAt: "2027-01-10T10:00:00.000Z", afterDeadline: true, withdrawnAt: "2027-01-11T10:00:00.000Z", feedback: [] }]);
  });

  it("is empty only with no version and no feedback", () => {
    expect(isEmpty(feedbackHistory([], [], null))).toBe(true);
    expect(isEmpty(feedbackHistory([], [], { at: "2027-01-10T10:00:00.000Z", feedback: null, corrected: true }))).toBe(false);
  });
});
