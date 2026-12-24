/**
 * The teacher's reads of wave 5 (WEB-30; N-04, N-07, N-17; §5 rules 5 and 17).
 *
 * - teacher.course-students.get: the students of a course with their group
 *   and the state of their work per assignment. A name the server does not
 *   have is `null`, never a stand-in.
 * - teacher.assignment-overview.get: one row per student; no text, no hash
 *   and no submission id.
 * - teacher.submission-receipt.get: the same body as student.submission.get,
 *   read by the same function (`readSubmissionState`, WEB-22), so the teacher
 *   sees exactly the receipt the student sees and it passes the same
 *   schema-check (rule 5). The server writes the access log (rule 17).
 *
 * Every answer outside its closed shape, an unknown field included, is
 * `nepoznato`: an error, never shown. Another teacher's, an unknown and a
 * malformed id read as an empty list (SRV-29) or 404 (SRV-30).
 *
 * The caller passes the transport (`TeacherCall`): the page gives the contract
 * client, tests a fake.
 */

import type { ApiResult, Input } from "./api";
import { matchesSchema, type Schema } from "./schema-check";
import { readSubmissionState, type LocalCall, type Read, type SubmissionRead } from "./submission";
import { askWithheld } from "./withheld-reads";

export type TeacherRoute = "teacher.course-students.get" | "teacher.assignment-overview.get" | "teacher.assignment-overview-second.get" | "teacher.submission-receipt.get" | "teacher.submission-receipt-second.get";

/** The transport of these routes, as createApi gives it. */
export type TeacherCall = <Id extends TeacherRoute>(
  id: Id, input: Input<Id>,
) => Promise<ApiResult<Id>>;

export type WorkState = "predano" | "nije_predano" | "nakon_roka" | "ceka";
export type EvidenceRecord = "continuous" | "with_gaps";

export type CourseStudent = {
  readonly studentId: string;
  readonly name: string | null;
  readonly group: string | null;
  readonly works: readonly { readonly assignmentId: string; readonly state: WorkState }[];
};

export type OverviewRow = {
  readonly studentId: string;
  readonly name: string | null;
  readonly group: string | null;
  readonly submitted: boolean;
  /** UTC minute, `YYYY-MM-DDTHH:MMZ`; null until submitted, and while names are withheld. */
  readonly requestedMinute: string | null;
  /** Null while names are withheld: neither late nor on time. */
  readonly afterDeadline: boolean | null;
  /** From the receipt; null while the receipt is not bound (`ceka`) or nothing is submitted. */
  readonly evidenceRecord: EvidenceRecord | null;
  /** TODO(ugovor): optional until SRV-27 (3.2.0) makes it part of the contract; links the row to N-07. */
  readonly documentId?: string;
};

const UNKNOWN = { kind: "nepoznato" } as const;
const EXPIRED = { kind: "session-expired" } as const;
const UUID = { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" } as const;
const TEXT = { type: "string", minLength: 1, maxLength: 256 } as const;
const OR_NULL = (schema: Schema): Schema => ({ anyOf: [{ type: "null" }, schema] });
const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const list = (key: string, item: Schema): Schema => closed({ [key]: { type: "array", items: item } });

// TODO(ugovor): local shapes until 3.2.0 (SRV-27).
const STUDENTS = list("students", closed({
  studentId: UUID,
  name: OR_NULL(TEXT),
  group: OR_NULL(TEXT),
  works: { type: "array", items: closed({ assignmentId: UUID, state: { anyOf: ["predano", "nije_predano", "nakon_roka", "ceka"].map((c) => ({ const: c })) } }) },
}));
/** The server's minute (`YYYY-MM-DDTHH:MM:00.000Z`, LOK-WEB-2); the row keeps `YYYY-MM-DDTHH:MMZ`. */
const WIRE_MINUTE = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00\\.000Z$" } as const;
const NAME = { type: "string", minLength: 1, maxLength: 255 } as const;
/** teacher.assignment-overview.get as the contract gives it (LOK-WEB-2). */
const OVERVIEW = list("students", closed({
  studentId: UUID,
  givenName: OR_NULL(NAME),
  familyName: OR_NULL(NAME),
  groupName: OR_NULL({ type: "string", minLength: 1 }),
  submitted: { type: "boolean" },
  requestedMinute: OR_NULL(WIRE_MINUTE),
  afterDeadline: OR_NULL({ type: "boolean" }),
  evidenceRecord: { anyOf: [{ type: "null" }, { const: "continuous" }, { const: "with_gaps" }] },
}));

type OverviewWire = {
  studentId: string; givenName: string | null; familyName: string | null; groupName: string | null;
  submitted: boolean; requestedMinute: string | null; afterDeadline: boolean | null; evidenceRecord: EvidenceRecord | null;
};

/** The contract row as the page's row; a half name, or a deadline flag that disagrees with `submitted`, is null (contradiction). */
function toRow(w: OverviewWire): OverviewRow | null {
  if ((w.givenName === null) !== (w.familyName === null)) return null;
  if (!w.submitted && w.afterDeadline !== null) return null;
  return {
    studentId: w.studentId,
    name: w.givenName === null ? null : `${w.givenName} ${w.familyName}`,
    group: w.groupName,
    submitted: w.submitted,
    requestedMinute: w.requestedMinute === null ? null : `${w.requestedMinute.slice(0, 16)}Z`,
    afterDeadline: w.submitted ? w.afterDeadline : false,
    evidenceRecord: w.evidenceRecord,
  };
}

/**
 * A row is consistent: a time and a record only when submitted, after the deadline only when submitted. A
 * submitted row without them comes only from the `second` route, with no name either.
 */
function consistent(row: OverviewRow, second: boolean): boolean {
  if (!row.submitted) return row.requestedMinute === null && row.evidenceRecord === null && !row.afterDeadline;
  if (row.requestedMinute === null || row.afterDeadline === null) {
    return second && row.requestedMinute === null && row.afterDeadline === null && row.name === null;
  }
  return realMinute(row.requestedMinute);
}

const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;

/** A real UTC minute: the calendar date exists and the hour and minute are in range. */
function realMinute(minute: string): boolean {
  const [date, time] = minute.slice(0, -1).split("T") as [string, string];
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [h, min] = time.split(":").map(Number) as [number, number];
  return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate() && h <= 23 && min <= 59;
}

/** What a read looks at in an answer, whatever the route. */
type Answer = { readonly ok: true; readonly status: number; readonly body: unknown } | { readonly ok: false; readonly status: number };

async function read<T>(
  ask: () => Promise<Answer>, schema: Schema, take: (body: unknown) => Read<T>,
): Promise<Read<T>> {
  try {
    const result = await ask();
    if (result.ok) return result.status === 200 && matchesSchema(schema, result.body) ? take(result.body) : UNKNOWN;
    return result.status === 401 ? EXPIRED : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}

/** teacher.course-students.get (N-04): a student or an assignment of one student twice is `nepoznato`. */
export function readCourseStudents(call: TeacherCall, courseId: string): Promise<Read<{ kind: "ready"; students: CourseStudent[] }>> {
  return read(() => call("teacher.course-students.get", { params: { courseId }, query: undefined, body: undefined }), STUDENTS, (body) => {
    const { students } = body as { students: CourseStudent[] };
    const once = unique(students.map((s) => s.studentId)) && students.every((s) => unique(s.works.map((w) => w.assignmentId)));
    return once ? { kind: "ready", students } : UNKNOWN;
  });
}

/** teacher.assignment-overview.get (N-17): a contradictory row makes the whole read `nepoznato`. */
export async function readAssignmentOverview(call: TeacherCall, assignmentId: string): Promise<Read<{ kind: "ready"; rows: OverviewRow[] }>> {
  let second = false;
  const ask = async () => {
    const { route, result } = await askWithheld("teacher.assignment-overview.get", { params: { assignmentId }, query: undefined, body: undefined }, call);
    second = route !== "teacher.assignment-overview.get";
    return result;
  };
  return read(ask, OVERVIEW, (body) => {
    const mapped = (body as { students: OverviewWire[] }).students.map(toRow);
    if (mapped.some((r) => r === null)) return UNKNOWN;
    const rows = mapped as OverviewRow[];
    return rows.every((r) => consistent(r, second)) && unique(rows.map((r) => r.studentId)) ? { kind: "ready", rows } : UNKNOWN;
  });
}

/**
 * teacher.submission-receipt.get (N-07): the student's read
 * itself over the teacher's route, so the shape, the receipt check and the
 * outcomes are the student's. A receipt for another assignment is `nepoznato`.
 */
export function readTeacherReceipt(call: TeacherCall, assignmentId: string, studentId: string): Promise<SubmissionRead> {
  const local: LocalCall = (id) =>
    id === "student.submission.get"
      ? call("teacher.submission-receipt.get", { params: { assignmentId, studentId }, query: undefined, body: undefined })
      : Promise.reject(new Error(`teacher-reads: ${id} is not a teacher read`));
  return readSubmissionState(local, assignmentId);
}

/** A submission whose receipt the server holds back while the assignment hides its students' names (ARH-S8c). */
export type WithheldSubmission =
  | { readonly kind: "zadrzano"; readonly revision: number; readonly evidenceRecord: EvidenceRecord }
  | { readonly kind: "zadrzano_ceka"; readonly revision: number };

const REVISION = { type: "integer", minimum: 1 } as const;
const WITHHELD: Schema = {
  oneOf: [
    {
      type: "object",
      additionalProperties: false,
      required: ["state", "revision", "assignmentVersion", "evidenceRecord"],
      properties: { state: { const: "zadrzano" }, revision: REVISION, assignmentVersion: REVISION, evidenceRecord: { anyOf: [{ const: "continuous" }, { const: "with_gaps" }] } },
    },
    {
      type: "object",
      additionalProperties: false,
      required: ["state", "revision"],
      properties: { state: { const: "zadrzano_ceka" }, revision: REVISION },
    },
  ],
};

export function isWithheld(read: { readonly kind: string }): read is WithheldSubmission {
  return read.kind === "zadrzano" || read.kind === "zadrzano_ceka";
}

/**
 * readTeacherReceipt that also knows a withheld receipt. The first route is asked first and only its
 * 503 asks the second one, so a server without the second route (404) gives the same outcome as before.
 */
export async function readTeacherReceiptOrWithheld(
  call: TeacherCall, assignmentId: string, studentId: string,
): Promise<SubmissionRead | WithheldSubmission> {
  let busy = false;
  const first = await readTeacherReceipt(async (id, input) => {
    const answer = await call(id, input);
    busy = !answer.ok && answer.status === 503;
    return answer;
  }, assignmentId, studentId);
  if (!busy) return first;

  let second: Awaited<ReturnType<TeacherCall>>;
  try {
    second = await call("teacher.submission-receipt-second.get", { params: { assignmentId, studentId }, query: undefined, body: undefined });
  } catch {
    return first;
  }
  if (!second.ok) return second.status === 401 ? EXPIRED : first;
  if (second.status === 200 && matchesSchema(WITHHELD, second.body)) {
    const body = second.body as { state: "zadrzano"; revision: number; evidenceRecord: EvidenceRecord } | { state: "zadrzano_ceka"; revision: number };
    return body.state === "zadrzano"
      ? { kind: "zadrzano", revision: body.revision, evidenceRecord: body.evidenceRecord }
      : { kind: "zadrzano_ceka", revision: body.revision };
  }
  // Names shown in between: the other states have the first route's shape and pass its checks.
  const answer = second;
  return readTeacherReceipt(() => Promise.resolve(answer), assignmentId, studentId);
}
