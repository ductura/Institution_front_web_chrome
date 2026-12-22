/**
 * Mentorship requests for the teacher (WEB-30; N-16, B-6, P-6).
 *
 * teacher.mentorship-requests.get lists the open requests;
 * mentorship.request-approve.post and mentorship.request-decline.post
 * (ARH-E2) approve or decline one. The decision is `odluceno` only after the
 * server's answer names the same request and its new state (B-6): no success
 * before that. A reason goes only with
 * `decline`, at most 600 characters (proposal, as PD-4); a reason with
 * `approve`, a blank or a longer one is not sent. Until P-6 the reason is
 * kept by the server only and never shown to the student.
 *
 * The routes are in the migration contract in the server's shape (LOK-WEB-5,
 * openapi v1): the list names the student by given and family name (or not at
 * all) and carries no title; the decision answer names the request, its state
 * and, for an approval, the new mentorship's id.
 *
 * Idempotency: the contract has no Idempotency-Key header for these routes;
 * the key is the request id in the path. A repeated approval of the same
 * request answers 200 with the same mentorship (vector "approved-again"), so a
 * retry after a lost answer sends the same id and records nothing twice; a
 * repeated decline answers 409, which drops the request and reads the list
 * again. The caller passes the transport
 * (`MentorshipCall`): the page gives the contract client, tests a fake.
 */

import { matchesSchema, type Schema } from "./schema-check";
import type { Read } from "./submission";

export type DecisionRoute = "mentorship.request-approve.post" | "mentorship.request-decline.post";
export type MentorshipCall = (
  id: "teacher.mentorship-requests.get" | DecisionRoute,
  input: {
    readonly params: { readonly requestId: string } | undefined;
    readonly query: undefined;
    readonly body?: { readonly reason?: string };
  },
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

export type MentorshipRequest = {
  readonly requestId: string;
  /** "Given Family", or null when the server does not name the student. */
  readonly studentName: string | null;
  readonly workType: string;
  readonly requestedAt: string;
};

export type Decision = "approve" | "decline";
export type DecisionInput = { readonly requestId: string; readonly decision: Decision; readonly reason?: string };
export type DecisionOutcome =
  | { readonly kind: "odluceno"; readonly requestId: string; readonly decision: Decision }
  /** 409: already decided or withdrawn; the list is read again. */
  | { readonly kind: "vec-odluceno" }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "invalid" }
  /** 408, 503, a broken connection, any other shape: the decision may be recorded. */
  | { readonly kind: "nepoznato" };

export const REASON_MAX = 600;

const UNKNOWN = { kind: "nepoznato" } as const;
const UUID = { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" } as const;
const NAME = { type: "string", minLength: 1, maxLength: 255 } as const;
const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const WORK_TYPES = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"];
const DECISION = { anyOf: [{ const: "approve" }, { const: "decline" }] } as const;

// openapi v1: teacher.mentorship-requests.get, mentorship.request-approve.post and mentorship.request-decline.post.
const REQUESTS: Schema = closed({
  requests: {
    type: "array",
    items: closed({
      requestId: UUID,
      student: { anyOf: [{ type: "null" }, closed({ givenName: NAME, familyName: NAME })] },
      workType: { anyOf: WORK_TYPES.map((c) => ({ const: c })) },
      requestedAt: { type: "string", format: "date-time" },
    }),
  },
});
const APPROVED: Schema = closed({ requestId: UUID, state: { const: "approved" }, mentorshipId: UUID });
const DECLINED: Schema = closed({ requestId: UUID, state: { const: "declined" } });
type WireRequest = Omit<MentorshipRequest, "studentName"> & { student: { givenName: string; familyName: string } | null };
const REASON = { type: "string", minLength: 1, maxLength: REASON_MAX } as const;

/** teacher.mentorship-requests.get. */
export async function readMentorshipRequests(call: MentorshipCall): Promise<Read<{ kind: "ready"; requests: MentorshipRequest[] }>> {
  try {
    const result = await call("teacher.mentorship-requests.get", { params: undefined, query: undefined });
    if (!result.ok) return result.status === 401 ? { kind: "session-expired" } : UNKNOWN;
    if (result.status !== 200 || !matchesSchema(REQUESTS, result.body)) return UNKNOWN;
    const wire = (result.body as { requests: WireRequest[] }).requests;
    if (new Set(wire.map((r) => r.requestId)).size !== wire.length) return UNKNOWN;
    const requests = wire.map(({ student, ...rest }): MentorshipRequest => ({
      ...rest, studentName: student === null ? null : `${student.givenName} ${student.familyName}`,
    }));
    return { kind: "ready", requests };
  } catch {
    return UNKNOWN;
  }
}

/** False when the input must not be sent: a reason with approve, a blank or an over-long one, a malformed id. */
export function decisionSendable(input: DecisionInput): boolean {
  if (!matchesSchema(UUID, input.requestId) || !matchesSchema(DECISION, input.decision)) return false;
  if (input.reason === undefined) return true;
  return input.decision === "decline" && matchesSchema(REASON, input.reason) && input.reason.trim() !== "";
}

/** mentorship.request-approve.post or mentorship.request-decline.post. Never throws. */
export async function decideMentorshipRequest(call: MentorshipCall, input: DecisionInput): Promise<DecisionOutcome> {
  if (!decisionSendable(input)) return { kind: "greska", code: "invalid" };
  const { requestId, decision } = input;
  const params = { requestId };
  try {
    const result = decision === "approve"
      ? await call("mentorship.request-approve.post", { params, query: undefined })
      : await call("mentorship.request-decline.post", { params, query: undefined, body: input.reason === undefined ? {} : { reason: input.reason } });
    if (result.ok) {
      if (result.status !== 200 || !matchesSchema(decision === "approve" ? APPROVED : DECLINED, result.body)) return UNKNOWN;
      // The answer names the request: another request's answer is no success.
      return (result.body as { requestId: string }).requestId === requestId ? { kind: "odluceno", requestId, decision } : UNKNOWN;
    }
    if (result.status === 401) return { kind: "session-expired" };
    if (result.status === 409) return { kind: "vec-odluceno" };
    if (result.status === 422) return { kind: "greska", code: "invalid" };
    // 404 (unknown or another teacher's request), 403, 408, 503, a rejected input: the decision may be recorded or not.
    return UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}
