// NF-A-MENTOR-PRIJENOS-WEB: what the administrator does after a teacher role is revoked and while a mentor's temporary
// substitute waits for a decision. mentorship.transfer-preview.get lists what the person still holds,
// mentorship.transfer.post moves the open mentorships and committee seats to one confirmed teacher,
// mentorship.substitutions.get (rows with part "admin") and mentorship.substitution-decision.post carry the substitution requests.
// Every answer is parsed whole: a row that does not fit the contract makes the read "unavailable", never a shorter list.
// One attempt per call, never a retry. Only a 200 counts as done; a broken connection says it is not known (B-6).
// §3: nothing here carries the content of a work; the administrator sees people, kinds of work and dates only.

import { createApi, type ApiOptions } from "@/client/api";

import { settleWrite } from "../../shared/actions/write-outcome";
import { invalidInput } from "../reads";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WORK_TYPES = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"] as const;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const instant = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

export type WorkType = (typeof WORK_TYPES)[number];
export type PersonName = { readonly givenName: string; readonly familyName: string } | null;

export type OpenMentorship = { readonly mentorshipId: string; readonly workType: WorkType; readonly startedAt: string };
export type CommitteeSeat = { readonly documentId: string; readonly role: "chair" | "member" };
export type OpenCourse = { readonly courseId: string; readonly name: string; readonly academicYear: string; readonly holder: boolean };
export type PendingTransfer = {
  readonly mentorships: readonly OpenMentorship[];
  readonly committees: readonly CommitteeSeat[];
  readonly courses: readonly OpenCourse[];
};

export type FailedKind = "signedOut" | "denied" | "unavailable";
export type Read<T> = { kind: "ok"; value: T } | { kind: FailedKind };

const failed = (status: number): FailedKind => (status === 401 ? "signedOut" : status === 403 ? "denied" : "unavailable");

function parseMentorship(v: unknown): OpenMentorship | null {
  if (!isRecord(v) || typeof v.mentorshipId !== "string" || !UUID.test(v.mentorshipId)) return null;
  if (!(WORK_TYPES as readonly unknown[]).includes(v.workType) || !instant(v.startedAt)) return null;
  return { mentorshipId: v.mentorshipId, workType: v.workType as WorkType, startedAt: v.startedAt };
}
function parseCommittee(v: unknown): CommitteeSeat | null {
  if (!isRecord(v) || typeof v.documentId !== "string" || v.documentId === "") return null;
  return v.role === "chair" || v.role === "member" ? { documentId: v.documentId, role: v.role } : null;
}
function parseCourse(v: unknown): OpenCourse | null {
  if (!isRecord(v) || typeof v.courseId !== "string" || !UUID.test(v.courseId)) return null;
  if (typeof v.name !== "string" || v.name === "" || typeof v.academicYear !== "string" || typeof v.holder !== "boolean") return null;
  return { courseId: v.courseId, name: v.name, academicYear: v.academicYear, holder: v.holder };
}
function all<T>(rows: unknown, parse: (v: unknown) => T | null): T[] | null {
  if (!Array.isArray(rows)) return null;
  const parsed = rows.map(parse);
  return parsed.some((row) => row === null) ? null : (parsed as T[]);
}

/** The whole body or null; used for the preview and for the pendingTransfer of a revocation. */
export function parsePendingTransfer(body: unknown): PendingTransfer | null {
  if (!isRecord(body)) return null;
  const mentorships = all(body.mentorships, parseMentorship);
  const committees = all(body.committees, parseCommittee);
  const courses = all(body.courses, parseCourse);
  return mentorships === null || committees === null || courses === null ? null : { mentorships, committees, courses };
}

export const openCount = (p: PendingTransfer): number => p.mentorships.length + p.committees.length + p.courses.length;

/** mentorship.transfer-preview.get. Never throws. */
export async function readTransferPreview(teacherId: string, options: ApiOptions = {}): Promise<Read<PendingTransfer>> {
  if (!UUID.test(teacherId)) return { kind: "unavailable" };
  try {
    const result = await createApi(options)("mentorship.transfer-preview.get", { params: { teacherId }, query: undefined, body: undefined });
    if (!result.ok) return { kind: failed(result.status) };
    const value = parsePendingTransfer(result.body);
    return value === null ? { kind: "unavailable" } : { kind: "ok", value };
  } catch {
    return { kind: "unavailable" };
  }
}

export type TransferOutcome =
  | { kind: "moved"; mentorships: number; committees: number }
  | { kind: "nothing" } // 200 with transferId null: there was nothing left to move
  | { kind: "signedOut" }
  | { kind: "forbidden" }
  | { kind: "notFound" } // the person or the chosen teacher is not known here
  | { kind: "invalid" }
  | { kind: "unknown" }; // the move may or may not have happened

/** mentorship.transfer.post: every open mentorship and committee seat of `fromId` to `toId`. Never throws. */
export async function transferMentorships(fromId: string, toId: string, options: ApiOptions = {}): Promise<TransferOutcome> {
  if (!UUID.test(fromId) || !UUID.test(toId) || fromId.toLowerCase() === toId.toLowerCase()) return { kind: "invalid" };
  const outcome = await settleWrite(() => createApi(options)("mentorship.transfer.post", { params: { teacherId: fromId }, query: undefined, body: { toTeacherId: toId } }));
  if (outcome.kind === "unconfirmed") return { kind: "unknown" };
  if (outcome.kind === "done") {
    const b: unknown = outcome.result.body;
    if (!isRecord(b) || !Number.isInteger(b.mentorships) || !Number.isInteger(b.committees)) return { kind: "unknown" };
    if (b.transferId === null) return { kind: "nothing" };
    return typeof b.transferId === "string" && UUID.test(b.transferId)
      ? { kind: "moved", mentorships: b.mentorships as number, committees: b.committees as number } : { kind: "unknown" };
  }
  if (outcome.status === 401) return { kind: "signedOut" };
  if (outcome.status === 403) return { kind: "forbidden" };
  if (outcome.status === 404) return { kind: "notFound" };
  return invalidInput(outcome.status) ? { kind: "invalid" } : { kind: "unknown" };
}

export type SubstitutionRequest = {
  readonly substitutionId: string;
  readonly workType: WorkType;
  readonly mentorName: PersonName;
  readonly substituteName: PersonName;
  readonly startsAt: string;
  readonly endsAt: string;
};

const nameOf = (v: unknown): PersonName | undefined => {
  if (v === null) return null;
  return isRecord(v) && typeof v.givenName === "string" && typeof v.familyName === "string" ? { givenName: v.givenName, familyName: v.familyName } : undefined;
};

/** The administrator's rows that wait for a decision; other rows (decided, ended) are not requests. Null when a row does not fit. */
export function parseRequests(body: unknown): SubstitutionRequest[] | null {
  if (!isRecord(body) || !Array.isArray(body.substitutions)) return null;
  const out: SubstitutionRequest[] = [];
  for (const row of body.substitutions as unknown[]) {
    if (!isRecord(row) || typeof row.substitutionId !== "string" || !UUID.test(row.substitutionId)) return null;
    const mentorName = nameOf(row.mentorName);
    const substituteName = nameOf(row.substituteName);
    if (mentorName === undefined || substituteName === undefined) return null;
    if (!(WORK_TYPES as readonly unknown[]).includes(row.workType) || !instant(row.startsAt) || !instant(row.endsAt)) return null;
    if (typeof row.status !== "string" || typeof row.part !== "string") return null;
    if (row.part === "admin" && row.status === "pending") {
      out.push({ substitutionId: row.substitutionId, workType: row.workType as WorkType, mentorName, substituteName, startsAt: row.startsAt, endsAt: row.endsAt });
    }
  }
  return out;
}

/** mentorship.substitutions.get, reduced to what waits for the administrator. Never throws. */
export async function readRequests(options: ApiOptions = {}): Promise<Read<readonly SubstitutionRequest[]>> {
  try {
    const result = await createApi(options)("mentorship.substitutions.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return { kind: failed(result.status) };
    const value = parseRequests(result.body);
    return value === null ? { kind: "unavailable" } : { kind: "ok", value };
  } catch {
    return { kind: "unavailable" };
  }
}

export type DecisionOutcome =
  | { kind: "confirmed" }
  | { kind: "declined" }
  | { kind: "signedOut" }
  | { kind: "forbidden" }
  | { kind: "notFound" }
  | { kind: "settled" } // 409: somebody decided it, or it can no longer be decided
  | { kind: "invalid" }
  | { kind: "unknown" };

/** mentorship.substitution-decision.post. Never throws. */
export async function decideSubstitution(substitutionId: string, decision: "confirm" | "decline", options: ApiOptions = {}): Promise<DecisionOutcome> {
  if (!UUID.test(substitutionId)) return { kind: "notFound" };
  const outcome = await settleWrite(
    () => createApi(options)("mentorship.substitution-decision.post", { params: { substitutionId }, query: undefined, body: { decision } }),
    { expected: ({ body }) => {
      const b: unknown = body;
      if (!isRecord(b) || b.substitutionId !== substitutionId.toLowerCase() && b.substitutionId !== substitutionId) return false;
      return decision === "confirm" ? b.status === "scheduled" || b.status === "active" : b.status === "declined";
    } },
  );
  if (outcome.kind === "unconfirmed") return { kind: "unknown" };
  if (outcome.kind === "done") return { kind: decision === "confirm" ? "confirmed" : "declined" };
  if (outcome.status === 401) return { kind: "signedOut" };
  if (outcome.status === 403) return { kind: "forbidden" };
  if (outcome.status === 404) return { kind: "notFound" };
  if (outcome.status === 409) return { kind: "settled" };
  return invalidInput(outcome.status) ? { kind: "invalid" } : { kind: "unknown" };
}
