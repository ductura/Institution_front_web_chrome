// WEB-NUZ-PG: the reads of "Pregled rada" through createApi on a recorded transport. Invented data only.
import { describe, expect, it } from "vitest";

import { interviewStatus } from "./extras";
import { readGrade, readHeader, reviewReads } from "./read";

const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "rad-izmisljeni-b";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const STUDENT = "00000000-0000-4000-8000-0000000000e1";
const COURSE = "00000000-0000-4000-8000-0000000000b1";
const WORK = { documentId: DOCUMENT, studentId: STUDENT, studentName: "Student A", assignmentId: ASSIGNMENT, state: "nije_predano", prevDocumentId: null, nextDocumentId: null };
const COURSES = { courses: [{ id: COURSE, name: "Kolegij A", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [{
  id: ASSIGNMENT, title: "Lokalni mediji", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z",
  dueAt: "2026-11-30T22:59:00.000Z", currentVersion: 1, enrolledStudents: 12,
}] }] };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const error = (status: number, code: string) => json(status, { error: code, code, messageKey: "errors.x", status, requestId: "00000000-0000-4000-8000-000000000000" });

function server(answers: Record<string, () => Response>) {
  const sent: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    sent.push(path);
    const answer = answers[path];
    return answer === undefined ? error(503, "unavailable") : answer();
  };
  return { sent, options: { baseUrl: ORIGIN, fetchImpl } };
}

describe("WEB-NUZ-PG reads", () => {
  it("PG-7: keeps only the status on the given work and never infers an outcome from missing or invalid data", async () => {
    const path = `/api/v1/works/${DOCUMENT}/interview`;
    const empty = { questions: [], explanations: [], appointment: null, invitedAt: null, heldOn: null };
    const invited = { ...empty, invitedAt: "2026-11-11T10:00:00.000Z" };
    const cases = [
      [empty, "noRecord"], [invited, "invited"], [{ ...invited, heldOn: "2026-11-12" }, "held"],
      [{ ...invited, heldOn: "2026-02-31" }, "unavailable"], [{ ...invited, invitedAt: "2026-02-31T10:00:00.000Z" }, "unavailable"],
      [{ ...invited, heldOn: undefined }, "unavailable"], [{ ...empty, questions: undefined }, "unavailable"],
    ] as const;
    for (const [body, expected] of cases) {
      const { options, sent } = server({ [path]: () => json(200, body) });
      expect(await interviewStatus(DOCUMENT, options)).toBe(expected);
      expect(sent).toEqual([path]);
    }
    expect(await interviewStatus(DOCUMENT, server({}).options)).toBe("unavailable");
  });

  it("names course, task and deadline from the teacher's course list; a practice assignment from 409", async () => {
    const { sent, options } = server({
      [`/api/v1/teacher/works/${DOCUMENT}`]: () => json(200, WORK),
      "/api/v1/teacher/courses": () => json(200, COURSES),
      [`/api/v1/teacher/assignments/${ASSIGNMENT}/grade`]: () => error(409, "practice_assignment"),
    });
    const read = await readHeader(DOCUMENT, options);
    expect(read).toEqual({ kind: "ready", header: {
      facts: { studentName: "Student A", assignmentId: ASSIGNMENT, state: "nije_predano", previousId: null, nextId: null, receipt: null, revisionDue: null },
      context: { course: "Kolegij A", title: "Lokalni mediji", workType: "seminar_paper", dueAt: "2026-11-30T22:59:00.000Z" },
      grade: "practice",
    } });
    expect(sent).toContain("/api/v1/teacher/courses");
  });

  it("leaves the context out when the course list fails or does not list the assignment, never guessing", async () => {
    const { options } = server({
      [`/api/v1/teacher/works/${DOCUMENT}`]: () => json(200, WORK),
      "/api/v1/teacher/courses": () => json(200, { courses: [] }),
      [`/api/v1/teacher/assignments/${ASSIGNMENT}/grade`]: () => json(200, { eligible: true }),
    });
    const read = await readHeader(DOCUMENT, options);
    expect(read.kind === "ready" && read.header.context).toBeNull();
    expect(read.kind === "ready" && read.header.grade).toBe("eligible");
    expect(await readGrade(ASSIGNMENT, server({}).options)).toBe("unknown");
  });

  const RECEIPT = `/api/v1/teacher/assignments/${ASSIGNMENT}/students/${STUDENT}/submission`;
  const submitted = (answers: Record<string, () => Response>) => server({
    [`/api/v1/teacher/works/${DOCUMENT}`]: () => json(200, { ...WORK, studentName: null, state: "predano" }), ...answers,
  });
  it("marks a submitted work whose receipt is withheld", async () => {
    const { options } = submitted({ [`${RECEIPT}-v2`]: () => json(200, { state: "zadrzano", revision: 7, assignmentVersion: 2, evidenceRecord: "continuous" }) });
    const read = await readHeader(DOCUMENT, options);
    expect(read.kind === "ready" && read.header).toMatchObject({ withheld: true, facts: { state: "predano", receipt: null } });
  });

  it.each([
    ["the receipt is still being written", () => json(200, { state: "zadrzano_ceka", revision: 7 })],
    ["the server does not know the second route", () => error(404, "not_found")],
    ["the second route fails too", () => error(503, "unavailable")],
  ])("does not mark it when %s", async (_, answer) => {
    const read = await readHeader(DOCUMENT, submitted({ [`${RECEIPT}-v2`]: answer }).options);
    expect(read.kind === "ready" && "withheld" in read.header).toBe(false);
  });

  it("never asks the second route when the first one answers or the work is not submitted", async () => {
    const none = submitted({ [RECEIPT]: () => json(200, { state: "none" }) });
    await readHeader(DOCUMENT, none.options);
    const live = server({ [`/api/v1/teacher/works/${DOCUMENT}`]: () => json(200, WORK) });
    await readHeader(DOCUMENT, live.options);
    expect([...none.sent, ...live.sent].filter((path) => path.endsWith("-v2"))).toEqual([]);
  });

  it("passes on 401 and 404 of the work itself", async () => {
    expect(await readHeader(DOCUMENT, server({ [`/api/v1/teacher/works/${DOCUMENT}`]: () => error(401, "unauthorized") }).options)).toEqual({ kind: "signedOut" });
    expect(await readHeader(DOCUMENT, server({ [`/api/v1/teacher/works/${DOCUMENT}`]: () => error(404, "not_found") }).options)).toEqual({ kind: "notFound" });
  });

});

it.each(["typed", "unknown_input"])("R-155: retains a comparison filtered down to no rows for %s", async (origin) => {
  const rules = { basis: "submission", changedSince: true };
  const comparison = [{ origin, state: "in_line", measuredPercent: 2, thresholdPercent: 5 }];
  const { options } = server({
    [`/api/v1/works/${DOCUMENT}/origin-thresholds/v2`]: () => json(200, { comparison, rules }),
  });
  expect(await reviewReads(() => true, options).thresholds(DOCUMENT)).toEqual({
    kind: "ok", value: { rows: [], rules, emptyComparison: false },
  });
});
