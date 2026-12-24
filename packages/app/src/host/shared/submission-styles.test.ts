// D-332: the style of a submission is found by submissionId; anything unanswered is a failed read. Invented data only.
import { describe, expect, it, vi } from "vitest";

import { readStudentSubmissionStyle, readTeacherSubmissionStyle, type SubmissionStylesCall } from "./submission-styles";
import { submissionStylesCall } from "./submission-styles-transport";

const FIRST = "izmisljena-predaja-0001";
const SECOND = "izmisljena-predaja-0002";
const listed = [{ submissionId: FIRST, citationStyle: "fpzg" }, { submissionId: SECOND, citationStyle: "apa" }];
const answering = (answer: Awaited<ReturnType<SubmissionStylesCall>>) => vi.fn(async () => answer);

describe("style of one submission", () => {
  it("is matched by submissionId, whatever the order of the list", async () => {
    for (const submissions of [listed, [...listed].reverse()]) {
      const call = answering({ ok: true, body: { submissions } });
      expect(await readTeacherSubmissionStyle(call, "izmisljeni-rad", FIRST)).toEqual({ kind: "ready", citationStyle: "fpzg" });
      expect(await readStudentSubmissionStyle(call, "izmisljeni-zadatak", SECOND)).toEqual({ kind: "ready", citationStyle: "apa" });
      expect(call.mock.calls).toEqual([
        ["teacher.work-submission-citation-styles.get", { params: { documentId: "izmisljeni-rad" }, query: undefined, body: undefined }],
        ["student.assignment-submission-citation-styles.get", { params: { assignmentId: "izmisljeni-zadatak" }, query: undefined, body: undefined }],
      ]);
    }
  });

  it("fails when the submission is not in the list, and never takes another one's style", async () => {
    const call = answering({ ok: true, body: { submissions: listed.slice(0, 1) } });
    expect(await readTeacherSubmissionStyle(call, "izmisljeni-rad", SECOND)).toEqual({ kind: "failed" });
  });

  it("tells a signed-out reader from a failed read", async () => {
    expect(await readTeacherSubmissionStyle(answering({ ok: false, status: 401 }), "izmisljeni-rad", FIRST)).toEqual({ kind: "signedOut" });
    for (const status of [403, 404, 503]) {
      expect(await readTeacherSubmissionStyle(answering({ ok: false, status }), "izmisljeni-rad", FIRST)).toEqual({ kind: "failed" });
    }
    const offline: SubmissionStylesCall = async () => { throw new Error("offline"); };
    expect(await readStudentSubmissionStyle(offline, "izmisljeni-zadatak", FIRST)).toEqual({ kind: "failed" });
  });

  it("is a failed read until the pinned contract carries the routes", async () => {
    expect(await readStudentSubmissionStyle(submissionStylesCall, "izmisljeni-zadatak", FIRST)).toEqual({ kind: "failed" });
  });
});
