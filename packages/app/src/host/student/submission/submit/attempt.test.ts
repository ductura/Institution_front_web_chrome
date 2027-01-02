import { describe, expect, it, vi } from "vitest";

import { readSubmissionState, SUBMISSION_ATTEMPT_HEADER, type SubmissionRead } from "../../../../../../../src/client/submission";
import { stateForAttempt, submissionAttempt, submissionStateCall } from "./attempt";

const { send } = vi.hoisted(() => ({ send: vi.fn<typeof fetch>() }));
vi.mock("../../../../../../../src/client/api", async (orig) => ({
  ...(await orig<object>()), transportWithin: () => send,
}));

const assignmentId = "00000000-0000-4000-8000-000000000001";
const target = { assignmentId, documentId: "ogled", revision: 3 };

describe("AR2.1-14 submission attempts", () => {
  it("only reuses the id of a retry of the same target", () => {
    const sent = submissionAttempt(target, null);
    expect(sent.attemptId).toBeDefined();
    expect(submissionAttempt(target, sent)).toEqual(sent);
    for (const other of [{ revision: 4 }, { assignmentId: "another" }, { documentId: "other" }]) {
      expect(submissionAttempt({ ...target, ...other }, sent).attemptId).not.toBe(sent.attemptId);
    }
    expect(submissionAttempt(target, null).attemptId).not.toBe(sent.attemptId);
  });

  it("does not accept an echoed attempt with a different document or revision", () => {
    const pending = { kind: "ceka", revision: 3, requestedAt: "2026-11-20T09:00:00.000000Z" } as const;
    expect(stateForAttempt(target, pending)).toBe(pending);
    expect(stateForAttempt({ ...target, revision: 4 }, pending)).toEqual({ kind: "nepoznato" });
    const confirmed = { kind: "potvrdeno", receipt: { payload: target } } as Extract<SubmissionRead, { kind: "potvrdeno" }>;
    expect(stateForAttempt(target, confirmed)).toBe(confirmed);
    for (const other of [{ revision: 4 }, { assignmentId: "another" }, { documentId: "other" }]) {
      expect(stateForAttempt({ ...target, ...other }, confirmed)).toEqual({ kind: "nepoznato" });
    }
  });

  it("asks the student route for exactly this attempt and refuses a legacy reply for a pending POST", async () => {
    vi.stubGlobal("location", { origin: "https://example.invalid" });
    try {
      const expected = submissionAttempt(target, null).attemptId!;
      const body = { state: "ceka", revision: 3, requestedAt: "2026-11-20T09:00:00.000000Z" };
      send.mockResolvedValueOnce(Response.json(body));
      expect(await readSubmissionState(submissionStateCall, assignmentId, expected)).toEqual({ kind: "nepoznato" });
      const [url, init] = send.mock.calls[0]!;
      expect(String(url)).toContain(`/student/assignments/${assignmentId}/submission`);
      expect(init?.cache).toBe("no-store");
      expect(new Headers(init?.headers).get(SUBMISSION_ATTEMPT_HEADER)).toBe(expected);
      send.mockResolvedValueOnce(Response.json(body, { headers: { [SUBMISSION_ATTEMPT_HEADER]: expected } }));
      expect(await readSubmissionState(submissionStateCall, assignmentId, expected)).toEqual({
        kind: "ceka", revision: 3, requestedAt: body.requestedAt,
      });
    } finally { vi.unstubAllGlobals(); }
  });
});
