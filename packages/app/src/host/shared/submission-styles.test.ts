// D-332: the style of a submission is found by submissionId; anything unanswered is a failed read. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { createApi } from "@/client/api";
import { stubCall, type LooseReply } from "./api-call-stub";
import { readStudentSubmissionStyle, readTeacherSubmissionStyle, type SubmissionStylesCall } from "./submission-styles";

const FIRST = "izmisljena-predaja-0001";
const SECOND = "izmisljena-predaja-0002";
const listed = [{ submissionId: FIRST, citationStyle: "fpzg" }, { submissionId: SECOND, citationStyle: "apa" }];
const answering = (answer: LooseReply) => {
  const seen = vi.fn(async (..._sent: unknown[]) => answer);
  return { call: stubCall<SubmissionStylesCall>(seen), seen };
};

describe("style of one submission", () => {
  it("is matched by submissionId, whatever the order of the list", async () => {
    for (const submissions of [listed, [...listed].reverse()]) {
      const { call, seen } = answering({ ok: true, status: 200, body: { submissions } });
      expect(await readTeacherSubmissionStyle(call, "izmisljeni-rad", FIRST)).toEqual({ kind: "ready", citationStyle: "fpzg" });
      expect(await readStudentSubmissionStyle(call, "izmisljeni-zadatak", SECOND)).toEqual({ kind: "ready", citationStyle: "apa" });
      expect(seen.mock.calls).toEqual([
        ["teacher.work-submission-citation-styles.get", { params: { documentId: "izmisljeni-rad" }, query: undefined, body: undefined }],
        ["student.assignment-submission-citation-styles.get", { params: { assignmentId: "izmisljeni-zadatak" }, query: undefined, body: undefined }],
      ]);
    }
  });

  it("fails when the submission is not in the list, and never takes another one's style", async () => {
    const { call } = answering({ ok: true, status: 200, body: { submissions: listed.slice(0, 1) } });
    expect(await readTeacherSubmissionStyle(call, "izmisljeni-rad", SECOND)).toEqual({ kind: "failed" });
  });

  // With names hidden the teacher's address and the list carry labels in place of ids; a round without one is never bound by its order.
  it("binds a hidden submission by its label, and never by its place", async () => {
    const [work, first, second] = ["rad-7f3a", "predaja-0c19", "predaja-b84e"];
    const { call, seen } = answering({ ok: true, status: 200, body: { submissions: [{ submissionId: second, citationStyle: "ieee" }, { submissionId: first, citationStyle: "apa" }] } });
    expect(await readTeacherSubmissionStyle(call, work, first)).toEqual({ kind: "ready", citationStyle: "apa" });
    expect(await readTeacherSubmissionStyle(call, work, second)).toEqual({ kind: "ready", citationStyle: "ieee" });
    for (const round of ["1", "attempt-1", ""]) expect(await readTeacherSubmissionStyle(call, work, round)).toEqual({ kind: "failed" });
    expect(seen.mock.calls[0]?.[1]).toMatchObject({ params: { documentId: work } });
  });

  // R-189: a submission from before the record stays null, and an older server that sends neither field claims nothing.
  it("carries the application of that submission, and tells an unrecorded one from an unanswered one", async () => {
    const apiVersion = "1.537.0";
    const componentsSha256 = "a".repeat(64);
    const own = async (row: object) => readTeacherSubmissionStyle(answering({ ok: true, status: 200, body: { submissions: [
      { submissionId: SECOND, citationStyle: "ieee", apiVersion: "9.9.9", componentsSha256: "b".repeat(64) },
      { submissionId: FIRST, citationStyle: "apa", ...row }] } }).call, "izmisljeni-rad", FIRST);
    const ready = { kind: "ready", citationStyle: "apa" };
    expect(await own({ apiVersion, componentsSha256, printVersion: 2 })).toEqual({ ...ready, printVersion: 2, build: { apiVersion, componentsSha256 } });
    expect(await own({ apiVersion, componentsSha256: null })).toEqual({ ...ready, build: { apiVersion, componentsSha256: null } });
    expect(await own({ apiVersion: null, componentsSha256: null })).toEqual({ ...ready, build: { apiVersion: null, componentsSha256: null } });
    expect(await own({ apiVersion })).toEqual({ ...ready, build: { apiVersion, componentsSha256: null } });
    expect(await own({})).toEqual(ready);
    expect(await own({ apiVersion, printVersion: 0 })).toEqual({ kind: "failed" });
  });

  it("tells a signed-out reader from a failed read", async () => {
    expect(await readTeacherSubmissionStyle(answering({ ok: false, status: 401 }).call, "izmisljeni-rad", FIRST)).toEqual({ kind: "signedOut" });
    for (const status of [403, 404, 503]) {
      expect(await readTeacherSubmissionStyle(answering({ ok: false, status }).call, "izmisljeni-rad", FIRST)).toEqual({ kind: "failed" });
    }
    const offline: SubmissionStylesCall = async () => { throw new Error("offline"); };
    expect(await readStudentSubmissionStyle(offline, "izmisljeni-zadatak", FIRST)).toEqual({ kind: "failed" });
  });

  it("goes through the generated client to the route of each reader", async () => {
    const assignment = "00000000-0000-4000-8000-0000000000b1";
    const submissionId = "00000000-0000-4000-8000-0000000000a1";
    const fetched = vi.fn(async (_url: string) => new Response(JSON.stringify({ submissions: [{ submissionId, citationStyle: "ieee" }] }),
      { status: 200, headers: { "content-type": "application/json" } }));
    const api = createApi({ baseUrl: "https://ustanova.primjer", fetchImpl: fetched as unknown as typeof fetch });
    expect(await readStudentSubmissionStyle(api, assignment, submissionId)).toEqual({ kind: "ready", citationStyle: "ieee" });
    expect(await readTeacherSubmissionStyle(api, "izmisljeni-rad", submissionId)).toEqual({ kind: "ready", citationStyle: "ieee" });
    expect(fetched.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      `/api/v1/student/assignments/${assignment}/submissions/citation-styles`,
      "/api/v1/teacher/works/izmisljeni-rad/submissions/citation-styles",
    ]);
  });
});

it("does not confuse the printing versions of submissions sharing a revision", async () => {
  const versions = listed.map((row, i) => ({ ...row, printVersion: i + 1 }));
  for (const read of [readTeacherSubmissionStyle, readStudentSubmissionStyle]) {
    const load = (submissions: object[]) => read(answering({ ok: true, status: 200, body: { submissions } }).call, "primjer", FIRST);
    expect(await load([...versions].reverse())).toEqual({ kind: "ready", citationStyle: "fpzg", printVersion: 1 });
    expect(await load([{ ...listed[0], printVersion: null }])).toEqual({ kind: "ready", citationStyle: "fpzg", printVersion: null });
    expect(await load([...versions, { ...listed[0], printVersion: 2 }])).toEqual({ kind: "failed" });
    expect(await load([...versions, versions[0]!])).toEqual({ kind: "failed" });
    for (const printVersion of [0, -1, 1.5, "1"]) {
      expect(await load([{ ...listed[0], printVersion }])).toEqual({ kind: "failed" });
    }
  }
});
