// WEB-NUZ-NZ NZ-2 and NZ-10: the N-17 port over createApi with a stand-in transport. One course or all,
// the rows joined with the course's students, the submissions and the extensions; invented data only.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../src/client/api";
import { workCode } from "./anonymous-grading/codes";
import { extensionsPort, overviewPort } from "./overview";
import { forgetTeamReads } from "./teaching-team/team-read";
import type { N17Card } from "./n17/model";

const K1 = "00000000-0000-4000-8000-0000000000c1";
const K2 = "00000000-0000-4000-8000-0000000000c2";
const A1 = "00000000-0000-4000-8000-0000000000a1";
const A2 = "00000000-0000-4000-8000-0000000000a2";
const S1 = "00000000-0000-4000-8000-0000000000b1";
const S2 = "00000000-0000-4000-8000-0000000000b2";
const task = (id: string, title: string) => ({
  id, title, workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: 2,
});
const COURSES = {
  courses: [
    { id: K1, name: "Ogledni kolegij A", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [task(A1, "Kućno kompostiranje")] },
    { id: K2, name: "Ogledni kolegij B", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [task(A2, "Prikaz članka")] },
  ],
};
const person = (studentId: string, given: string) => ({ studentId, givenName: given, familyName: "Oglednić", groupName: null });
const ANSWERS: Record<string, unknown> = {
  "/teacher/courses": COURSES,
  [`/teacher/courses/${K1}/students`]: { students: [
    { ...person(S1, "Ana"), assignments: [{ assignmentId: A1, documentId: "doc-1", workState: "submitted" }] },
    { ...person(S2, "Iva"), assignments: [{ assignmentId: A1, documentId: "doc-2", workState: "in_progress" }] },
  ] },
  [`/teacher/assignments/${A1}/overview`]: { students: [
    { ...person(S1, "Ana"), submitted: true, requestedMinute: "2026-11-05T20:14:00.000Z", afterDeadline: false, evidenceRecord: "continuous" },
    { ...person(S2, "Iva"), submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null },
  ] },
  [`/teacher/assignments/${A1}/submissions`]: { submissions: [
    { studentId: S1, documentId: "doc-1", submitted: true, revision: 3, requestedMinute: "2026-11-05T20:14:00.000Z", afterDeadline: false },
  ] },
  [`/teacher/assignments/${A1}/deadline-extensions`]: { extensions: [] },
  [`/courses/${K1}/team/view`]: { role: "holder", holderId: S2, assistants: [], students: [], groups: [] },
  [`/courses/${K1}/team`]: { holderId: S2, assistantIds: [] },
  [`/courses/${K1}/team/candidates`]: { candidates: [] },
};

function client(answers: Record<string, unknown>, asked: string[] = []) {
  return () => createApi({
    baseUrl: "http://127.0.0.1:1",
    fetchImpl: async (input) => {
      const path = new URL(String(input instanceof Request ? input.url : input)).pathname.replace(/^\/api\/v1/, "");
      asked.push(path);
      const body = answers[path];
      return body === undefined
        ? new Response(JSON.stringify({ code: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } })
        : new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    },
  });
}

describe("N-17 overview port (NZ-2, NZ-10)", () => {
  beforeEach(forgetTeamReads);
  it("SKP-9: a course the caller is not on (403 on the team view) has the role unknown, no failure, and is asked once", async () => {
    const asked: string[] = [];
    const inner = client(ANSWERS, asked);
    const call = () => {
      const api = inner();
      return ((id: string, input: never) => id === "institution.teaching-team-view.get"
        ? (asked.push("team-view"), Promise.resolve({ ok: false, status: 403, code: "forbidden" }))
        : (api as (i: string, n: never) => unknown)(id, input)) as unknown as ReturnType<typeof inner>;
    };
    const first = await overviewPort({ course: K1, task: null }, call).read();
    if (first.kind !== "ready") throw new Error(first.kind);
    expect(first.cards[0]!.role).toBe("unknown");
    expect(first.cards[0]!.rows).not.toBeNull();
    await overviewPort({ course: K1, task: null }, call).read();
    expect(asked.filter((p) => p === "team-view")).toHaveLength(1);
  });
  it("reads only the course of `?kolegij=` and joins the version, the state and the document", async ({ onTestFinished }) => {
    // The writing phase is observable only between this fixture's opening and deadline.
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-06T12:00:00Z"));
    onTestFinished(() => { clock.mockRestore(); });
    const asked: string[] = [];
    const read = await overviewPort({ course: K1, task: null }, client(ANSWERS, asked)).read();
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.course).toBe("Ogledni kolegij A");
    expect(read.cards.map((c) => c.assignmentId)).toEqual([A1]);
    expect(asked.some((p) => p.includes(A2) || p.includes(K2))).toBe(false);
    const [ana, iva] = read.cards[0]!.rows!;
    expect(ana).toMatchObject({ studentId: S1, submitted: true, version: 3, documentId: "doc-1", deadlineExtended: false });
    expect(iva).toMatchObject({ studentId: S2, phase: "writing", documentId: "doc-2", dueAt: "2026-12-15T22:59:00.000Z" });
    expect(read.cards[0]).toMatchObject({ courseId: K1, dueAt: "2026-12-15T22:59:00.000Z", role: "holder" });
  });
  it("an unknown course shows every course, and a failed overview fails only its card", async () => {
    const read = await overviewPort({ course: "nepostojeci", task: null }, client(ANSWERS)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.course).toBeUndefined();
    const cards: readonly N17Card[] = read.cards;
    expect(cards.map((c) => [c.assignmentId, c.rows === null])).toEqual([[A1, false], [A2, true]]);
    // The team view of K2 does not answer: its role is unknown, so N-17 offers it no entry that writes.
    expect(cards.map((c) => c.role)).toEqual(["holder", "unknown"]);
  });
  it("a failed join leaves the rows as the overview says them", async () => {
    const only = { "/teacher/courses": COURSES, [`/teacher/assignments/${A1}/overview`]: ANSWERS[`/teacher/assignments/${A1}/overview`] };
    const read = await overviewPort({ course: K1, task: null }, client(only)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    const [ana, iva] = read.cards[0]!.rows!;
    expect(ana!.version).toBeUndefined();
    expect(iva!.phase).toBeUndefined();
    expect(iva!.dueAt).toBeUndefined();
  });
  it("`?zadatak=` without `?kolegij=` shows only that assignment and reads no other course", async () => {
    const asked: string[] = [];
    const read = await overviewPort({ course: null, task: A1 }, client(ANSWERS, asked)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.course).toBeUndefined();
    expect(read.cards.map((c) => [c.courseId, c.assignmentId])).toEqual([[K1, A1]]);
    expect(asked.some((p) => p.includes(A2) || p.includes(K2))).toBe(false);
  });
  it("loads marks only for the opened assignment and shares a single read across reopenings", async () => {
    const asked: string[] = [];
    const read = await overviewPort({ course: null, task: null, deferMarks: true }, client({
      ...ANSWERS,
      [`/teacher/assignments/${A1}/students/${S1}/accommodation`]: { marked: true },
      [`/teacher/assignments/${A1}/students/${S2}/accommodation`]: { marked: false },
    }, asked)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    const calls = () => asked.filter((path) => path.endsWith("/accommodation"));
    expect(calls()).toEqual([]);
    const load = read.cards[0]!.loadMarks!;
    expect(load()).toBe(load());
    expect(await load()).toEqual(new Map([[S1, true], [S2, false]]));
    expect(calls()).toHaveLength(2);
    expect(calls().every((path) => path.includes(A1))).toBe(true);
  });
  it("F4-PM2-R08: the marks the server holds are read per student, and each row says marked or unmarked", async () => {
    const asked: string[] = [];
    const answers = {
      ...ANSWERS,
      [`/teacher/assignments/${A1}/students/${S1}/accommodation`]: { marked: true },
      [`/teacher/assignments/${A1}/students/${S2}/accommodation`]: { marked: false },
    };
    const read = await overviewPort({ course: K1, task: null }, client(answers, asked)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.cards[0]!.accommodationsUnavailable).toBeUndefined();
    expect(read.cards[0]!.rows!.map((r) => r.accommodation)).toEqual([true, false]);
    expect(asked.filter((p) => p.endsWith("/accommodation")).sort()).toEqual([
      `/teacher/assignments/${A1}/students/${S1}/accommodation`, `/teacher/assignments/${A1}/students/${S2}/accommodation`,
    ]);
  });
  it("F4-PM2-R08: marks the server does not answer say so once on the card, and no row is shown as unmarked", async () => {
    const read = await overviewPort({ course: K1, task: null }, client(ANSWERS)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.cards[0]!.accommodationsUnavailable).toBe(true);
    expect(read.cards[0]!.rows!.every((r) => r.accommodation === undefined)).toBe(true);
  });
  it("an assignment no course has (a stale link) shows every assignment, never an empty overview", async () => {
    const read = await overviewPort({ course: null, task: "nepostojeci" }, client(ANSWERS)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.cards.map((c) => c.assignmentId)).toEqual([A1, A2]);
  });
  it("a failed course read is unavailable, never an empty overview", async () => {
    expect(await overviewPort({ course: null, task: null }, client({})).read()).toEqual({ kind: "unavailable" });
  });
});

// ANON-OCJENJIVANJE-LOGIKA: a hidden assignment's rows carry codes; the course roster leaves the assignment out.
describe("N-17 overview port while grading is anonymous", () => {
  beforeEach(forgetTeamReads);
  const hidden = { students: [S1, S2].map((studentId) => ({
    studentId, givenName: null, familyName: null, groupName: null,
    submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null,
  })) };
  const answers = {
    ...ANSWERS,
    [`/teacher/assignments/${A1}/overview`]: hidden,
    [`/teacher/assignments/${A1}/anonymous-grading-v2`]: { state: "hidden", changedAt: null, changedByName: null, ungradedCount: 0, worksStarted: true },
  };
  const names = async (given: Record<string, unknown>) => {
    const read = await overviewPort({ course: K1, task: null }, client(given)).read();
    if (read.kind !== "ready") throw new Error(read.kind);
    return read.cards[0]!.rows!.map((row) => row.name);
  };

  it("shows codes instead of names", async () => {
    expect(await names(answers)).toEqual([`Šifra ${workCode(A1, S1)}`, `Šifra ${workCode(A1, S2)}`]);
  });

  it("asks nothing about a named student for a row with a code (ARH-S8c)", async () => {
    const asked: string[] = [];
    await overviewPort({ course: K1, task: null }, client(answers, asked)).read();
    expect(asked.filter((path) => path.startsWith(`/teacher/assignments/${A1}/students/`))).toEqual([]);
    forgetTeamReads();
    const named: string[] = [];
    await overviewPort({ course: K1, task: null }, client(ANSWERS, named)).read();
    expect(named).toContain(`/teacher/assignments/${A1}/students/${S1}/accommodation`);
  });

  it("the extension form tells the students apart by the same codes, and by no name it did not get", async () => {
    const students = async (given: Record<string, unknown>) => {
      const read = await extensionsPort(client(given)).read(A1);
      if (read.kind !== "ready") throw new Error(read.kind);
      return read.data.students?.map((student) => student.name);
    };
    expect(await students(answers)).toEqual([`Šifra ${workCode(A1, S1)}`, `Šifra ${workCode(A1, S2)}`]);
    expect(await students(ANSWERS)).toEqual(["Ana Oglednić", "Iva Oglednić"]);
    const { [`/teacher/assignments/${A1}/anonymous-grading-v2`]: _state, ...without } = answers;
    expect(await students(without)).toEqual([null, null]);
  });

  it("leaves the names out when the state cannot be read", async () => {
    const { [`/teacher/assignments/${A1}/anonymous-grading-v2`]: _state, ...without } = answers;
    expect(await names(without)).toEqual([null, null]);
  });
});
