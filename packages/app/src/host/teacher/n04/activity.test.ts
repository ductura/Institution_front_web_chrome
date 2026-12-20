// NTE-KLG-1B: "Zadnja aktivnost" and "Ocijenjeno x od y" per student; a field the read does not say stays out.
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { gradedCount, lastActivity, loadRoster, type RosterStudent, type RosterWork } from "./model";
import { courseStudentsPort } from "./port";

const work = (id: string, extra: Partial<RosterWork> = {}): RosterWork => ({ assignmentId: id, title: "T", workType: "essay", status: "submitted", ...extra });
const student = (works: RosterWork[]): RosterStudent => ({ studentId: "s", name: "Ana Ogledna", group: null, works });

describe("lastActivity", () => {
  it("takes the latest instant over the works", () => {
    expect(lastActivity(student([work("a", { lastActivityAt: "2026-11-01T10:00:00Z" }), work("b", { lastActivityAt: "2026-11-03T10:00:00Z" })])))
      .toEqual({ kind: "at", iso: "2026-11-03T10:00:00Z" });
  });
  it("says none when every work says null, unknown when no work says anything", () => {
    expect(lastActivity(student([work("a", { lastActivityAt: null })]))).toEqual({ kind: "none" });
    expect(lastActivity(student([work("a")]))).toEqual({ kind: "unknown" });
    expect(lastActivity(student([]))).toEqual({ kind: "unknown" });
  });
});

describe("gradedCount", () => {
  it("counts graded among the submitted works", () => {
    expect(gradedCount(student([work("a", { graded: true }), work("b", { graded: false }), work("c", { status: "writing", graded: false })])))
      .toEqual({ graded: 1, submitted: 2 });
  });
  it("is null when the read does not say, never 0 of n", () => {
    expect(gradedCount(student([work("a")]))).toBeNull();
  });
});

describe("port passes the fields of the contract", () => {
  it("keeps lastActivityAt and graded when given and leaves them out when absent", async () => {
    const body = { students: [{ studentId: "00000000-0000-4000-8000-0000000000e1", givenName: "Ana", familyName: "Ogledna", groupName: null, assignments: [
      { assignmentId: "00000000-0000-4000-8000-0000000000a1", documentId: null, workState: "submitted", lastActivityAt: "2026-11-03T10:00:00.000Z", graded: true },
      { assignmentId: "00000000-0000-4000-8000-0000000000a2", documentId: null, workState: "in_progress" },
    ] }] };
    const p = courseStudentsPort(() => createApi({
      baseUrl: "http://127.0.0.1:1",
      fetchImpl: async (input) => {
        const url = String(input instanceof Request ? input.url : input);
        return new Response(JSON.stringify(url.includes("/students") ? body : { courses: [] }), { status: 200, headers: { "content-type": "application/json" } });
      },
    }));
    const read = await loadRoster(p, "00000000-0000-4000-8000-0000000000c1");
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    const [a1, a2] = read.data.students[0]!.works;
    expect(a1).toMatchObject({ lastActivityAt: "2026-11-03T10:00:00.000Z", graded: true });
    expect(a2).not.toHaveProperty("lastActivityAt");
    expect(a2).not.toHaveProperty("graded");
  });
});
