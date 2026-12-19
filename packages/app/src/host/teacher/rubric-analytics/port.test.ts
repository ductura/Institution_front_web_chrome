import { describe, expect, it } from "vitest";

import { pooled, readRubricAnalytics, type Call } from "./port";

type Answer = { ok: true; status: 200; body: unknown } | { ok: false; status: number; code: string };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, body });
const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }];
const student = (id: string, groupName: string | null, workState: string, documentId: string | null) =>
  ({ studentId: id, givenName: "Ogledni", familyName: `Student ${id}`, groupName, assignments: [{ assignmentId: "Z1", documentId, workState, title: "Ogledni esej" }] });

function fake(routes: Record<string, (params: Record<string, string>) => Answer>, seen: string[] = []): Call {
  return (async (id: string, req: { params: Record<string, string> }) => { seen.push(id); return routes[id]!(req.params); }) as unknown as Call;
}
const base = {
  "teacher.course-students.get": () => ok({ students: [student("1", "A", "submitted", "d1"), student("2", "B", "submitted", "d2"), student("3", "A", "in_progress", "d3")] }),
  "teacher.assignment-rubric.get": () => ok({ version: 2, criteria: [{ id: "teza", title: "Teza", levels: LV }] }),
  "teacher.work-rubric.get": (p: Record<string, string>) => p.documentId === "d2" ? { ok: false, status: 503, code: "unavailable" } as Answer
    : ok({ rubricVersion: 2, marks: [{ criterionId: "teza", level: 0, note: "privatno" }] }),
};

describe("rubric analytics port (NTE-NOV-3)", () => {
  it("reads marks only for submitted works of the assignment and keeps a failed read apart", async () => {
    const seen: string[] = [];
    const read = await readRubricAnalytics(fake(base, seen), "c1", "z1");
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.title).toBe("Ogledni esej");
    expect(read.works).toEqual([
      { group: "A", marks: { kind: "marks", rubricVersion: 2, marks: [{ criterionId: "teza", level: 0 }] } },
      { group: "B", marks: { kind: "unread" } },
    ]);
    expect(seen.filter((r) => r === "teacher.work-rubric.get")).toHaveLength(2);
    expect(JSON.stringify(read)).not.toContain("privatno");
  });

  it("says no rubric, not found, signed out and not a teacher as such", async () => {
    expect((await readRubricAnalytics(fake({ ...base, "teacher.assignment-rubric.get": () => ok({ version: 0, criteria: [] }) }), "c1", "z1")).kind).toBe("noRubric");
    expect((await readRubricAnalytics(fake(base), "c1", "drugi")).kind).toBe("notFound");
    expect((await readRubricAnalytics(fake({ ...base, "teacher.assignment-rubric.get": () => ({ ok: false, status: 404, code: "not_found" }) }), "c1", "z1")).kind).toBe("notFound");
    expect((await readRubricAnalytics(fake({ ...base, "teacher.course-students.get": () => ({ ok: false, status: 401, code: "unauthorized" }) }), "c1", "z1")).kind).toBe("signedOut");
    expect((await readRubricAnalytics(fake({ ...base, "teacher.course-students.get": () => ({ ok: false, status: 403, code: "forbidden" }) }), "c1", "z1")).kind).toBe("notTeacher");
    expect((await readRubricAnalytics(fake({ ...base, "teacher.assignment-rubric.get": () => ok({ version: 2, criteria: [{ id: "x", title: "X", levels: LV.slice(0, 2) }] }) }), "c1", "z1")).kind).toBe("unavailable");
  });

  it("runs at most the limit at once and keeps the order", async () => {
    let live = 0, most = 0;
    const out = await pooled([1, 2, 3, 4, 5, 6, 7], 3, async (n) => { live++; most = Math.max(most, live); await new Promise((r) => setTimeout(r, 1)); live--; return n * 10; });
    expect(out).toEqual([10, 20, 30, 40, 50, 60, 70]);
    expect(most).toBe(3);
  });
});
