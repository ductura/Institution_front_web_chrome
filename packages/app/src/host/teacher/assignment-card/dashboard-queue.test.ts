import { describe, expect, it, vi } from "vitest";
import { reviewQueue } from "./dashboard-queue";
import { createReviewLedger } from "./review-ledger";

const time = "2026-01-01T10:00:00Z";
const courses = [{ assignments: [{ id: "a1", title: "Seminar", dueAt: time }] }] as unknown as Parameters<typeof reviewQueue>[0];
const work = { submitted: true, documentId: "doc1", studentId: "s1", revision: 3, requestedMinute: time };
const run = async (rows: object[], ledger = createReviewLedger()) => {
  const call = vi.fn(async () => ({ ok: true, body: { assignments: [{ assignmentId: "a1", submissions: rows }] } }));
  const result = await reviewQueue(courses, Date.parse(time), call as unknown as Parameters<typeof reviewQueue>[2], ledger, () => true);
  expect(call).toHaveBeenCalledTimes(1);
  return result;
};

describe("teacher review queue", () => {
  it("does not offer an unsubmitted or already reviewed revision", async () => {
    const ledger = createReviewLedger();
    ledger.remember("doc1", 3, time);
    expect(await run([work, { submitted: false }], ledger)).toEqual({ rows: [], incomplete: false });
    expect((await run([{ ...work, revision: 4 }], ledger)).rows[0]?.count).toBe(1);
    expect((await run([{ ...work, requestedMinute: "2026-01-02T10:00:00Z" }], ledger)).rows[0]?.count).toBe(1);
  });

  it("prioritises a verified pending student but does not count unknown reviews", async () => {
    const ledger = createReviewLedger();
    ledger.remember("doc2", null);
    const result = await run([work, { ...work, documentId: "doc2", studentId: "s2" }], ledger);
    expect(result.rows).toEqual([{ assignmentId: "a1", title: "Seminar", student: "s2", count: null }]);
  });

  it("does not confuse a failed read with a clear queue", async () => {
    const call = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await reviewQueue(courses, 0, call, null, () => true)).toEqual({ rows: [], incomplete: true });
  });

  it("reads the second route while names are withheld; a work reviewed at a time it cannot compare is unknown (ARH-S8c)", async () => {
    const asked: string[] = [];
    const rows = [{ ...work, requestedMinute: null }];
    const call = (async (id: string) => {
      asked.push(id);
      return id === "teacher.assignment-submissions.post" ? { ok: false, status: 503 } : { ok: true, body: { assignments: [{ assignmentId: "a1", submissions: rows }] } };
    }) as unknown as Parameters<typeof reviewQueue>[2];
    const ledger = createReviewLedger();
    ledger.remember("doc1", null);
    const queue = () => reviewQueue(courses, Date.parse(time), call, ledger, () => true);
    expect(await queue()).toEqual({ rows: [{ assignmentId: "a1", title: "Seminar", student: "s1", count: 1 }], incomplete: false });
    expect(asked).toEqual(["teacher.assignment-submissions.post", "teacher.assignment-submissions-second.post"]);
    ledger.remember("doc1", 3, time);
    expect((await queue()).rows).toEqual([{ assignmentId: "a1", title: "Seminar", student: "s1", count: null }]);
  });
});
