import { describe, expect, it } from "vitest";

import { workGradeHr as t } from "./messages.hr";
import { buildPut, formOf, historyOf, parsePoints, type FormState, type GradeEntry } from "./work-grade-model";

const entry = (over: Partial<GradeEntry> = {}): GradeEntry => ({ id: "e1", grade: "3", previousGrade: null, reason: null, published: false, recordedAt: "2026-12-01T10:00:00Z", points: null, previousPoints: null, ...over });
const form = (over: Partial<FormState> = {}): FormState => ({ grade: "4", reason: "", publish: false, pointsValue: "", pointsMax: "", ...over });

describe("work grade model", () => {
  it("the first grade needs no reason and sends no points field", () => {
    expect(buildPut(form(), null)).toEqual({ ok: true, body: { grade: "4", reason: null, publish: false } });
  });
  it("no grade chosen is refused", () => {
    expect(buildPut(form({ grade: null }), null)).toEqual({ ok: false, error: "grade" });
  });
  it("a changed grade needs a reason; the same grade does not", () => {
    expect(buildPut(form(), entry())).toEqual({ ok: false, error: "reasonNeeded" });
    expect(buildPut(form({ reason: "  Dorada.  " }), entry())).toEqual({ ok: true, body: { grade: "4", reason: "Dorada.", publish: false, points: null } });
    expect(buildPut(form({ grade: "3", publish: true }), entry()).ok).toBe(true);
  });
  it("changed or removed points need a reason", () => {
    const current = entry({ points: { value: 10, max: 20 } });
    expect(buildPut(form({ grade: "3", pointsValue: "12", pointsMax: "20" }), current)).toEqual({ ok: false, error: "pointsReasonNeeded" });
    expect(buildPut(form({ grade: "3" }), current)).toEqual({ ok: false, error: "pointsReasonNeeded" });
    expect(buildPut(form({ grade: "3", pointsValue: "10", pointsMax: "20" }), current).ok).toBe(true);
  });
  it("points: one decimal, comma allowed, never above the maximum, rest refused", () => {
    expect(parsePoints("12,5", "20")).toEqual({ ok: true, points: { value: 12.5, max: 20 } });
    for (const [v, m] of [["21", "20"], ["1.25", "20"], ["a", "20"], ["5", "0"], ["5", "1001"], ["5", ""], ["-1", "20"]]) expect(parsePoints(v!, m!)).toEqual({ ok: false });
    expect(parsePoints("", "")).toEqual({ ok: true, points: null });
  });
  it("a reason over the limit is refused", () => {
    expect(buildPut(form({ reason: "x".repeat(2001) }), null)).toEqual({ ok: false, error: "reasonTooLong" });
  });
  it("the history is by time of recording, never by grade", () => {
    const rows = [entry({ id: "a", grade: "5", recordedAt: "2026-12-01T10:00:00Z" }), entry({ id: "b", grade: "1", recordedAt: "2026-12-03T10:00:00Z" }), entry({ id: "c", grade: "3", recordedAt: "2026-12-02T10:00:00Z" })];
    expect(historyOf(rows).map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
  it("the form starts from the current entry", () => {
    expect(formOf(entry({ published: true, points: { value: 7, max: 10 } }))).toEqual({ grade: "3", reason: "", publish: true, pointsValue: "7", pointsMax: "10" });
  });
  it("the text calls the grade working and points to ISVU", () => {
    expect(t.note).toMatch(/radna/);
    expect(t.note).toMatch(/ISVU/);
  });
});
