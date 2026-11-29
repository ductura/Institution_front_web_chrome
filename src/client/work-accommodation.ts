/**
 * F4-PM2-R08 (M2.9, D-50): the approved accommodation mark of a work, read by the teacher.
 * teacher.student-accommodation.get answers `{ marked: boolean }` for one student of one assignment
 * (Institution_server#888). The teacher sees the mark only, never a reason.
 *
 * The route is in the WEB extract of the server contract (migration-contracts.generated.json), so the call is
 * the typed `createApi` client itself: the contract checks the params and the answer before this code sees it.
 */

import type { ApiResult, Input } from "./api";
import { matchesSchema, type Schema } from "./schema-check";

const ROUTE = "teacher.student-accommodation.get";

/** The generated client, narrowed to this one route (a stand-in transport fits it in tests). */
export type AccommodationCall = (id: typeof ROUTE, input: Input<typeof ROUTE>) => Promise<ApiResult<typeof ROUTE>>;

const MARK: Schema = {
  type: "object",
  required: ["marked"],
  properties: { marked: { type: "boolean" } },
  additionalProperties: false,
};

/** One student's mark; null when the read fails or the answer is off the shape. */
export async function readStudentAccommodation(call: AccommodationCall, assignmentId: string, studentId: string): Promise<boolean | null> {
  const answer = await call(ROUTE, { params: { assignmentId, studentId }, query: undefined, body: undefined }).catch(() => null);
  if (answer === null || !answer.ok || !matchesSchema(MARK, answer.body)) return null;
  return (answer.body as { marked: boolean }).marked;
}

/**
 * The marks of the students of one assignment, by student. One failed read makes the whole map null, so the
 * overview says "nedostupno" for the assignment rather than showing some students as unmarked.
 */
export async function readStudentAccommodations(
  call: AccommodationCall,
  assignmentId: string,
  studentIds: readonly string[],
): Promise<ReadonlyMap<string, boolean> | null> {
  const marks = await Promise.all(studentIds.map((id) => readStudentAccommodation(call, assignmentId, id)));
  if (marks.some((m) => m === null)) return null;
  return new Map(studentIds.map((id, i) => [id, marks[i] as boolean]));
}
