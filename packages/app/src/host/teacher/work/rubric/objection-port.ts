// NF-N-PRIGOVOR-WEB: the teacher's side of the objections to a published assessment, through the shared client only
// (teacher.assessment-objections.get, teacher.assessment-objection-answer.post). An answer counts as recorded only when
// the server's answer names this objection in the state asked for, with the text that was sent (B-6). The objection
// carries no student name: the page joins it to the roster it already reads.
import { objectionOf, validText, type Objection } from "../../../student/rubric/objection/model";
import type { Call } from "./port";
import { writeOutcome } from "../../../shared/actions/write-outcome";

export type TeacherObjection = Objection & { readonly documentId: string; readonly studentId: string; readonly answeredBy: string | null };

export type ObjectionsList =
  | { readonly kind: "ready"; readonly objections: readonly TeacherObjection[] }
  | { readonly kind: "signedOut" } | { readonly kind: "forbidden" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" };

export type AnswerDraft =
  | { readonly outcome: "answered"; readonly text: string }
  | { readonly outcome: "corrected"; readonly text: string; readonly correctedPublicationId: string };
export type AnswerOutcome =
  | { readonly kind: "recorded"; readonly objection: TeacherObjection }
  | { readonly kind: "conflict" } | { readonly kind: "invalid" } | { readonly kind: "signedOut" }
  | { readonly kind: "forbidden" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" } | { readonly kind: "unconfirmed" };

const isText = (v: unknown): v is string => typeof v === "string" && v !== "";

function teacherRow(row: unknown): TeacherObjection | null {
  const base = objectionOf(row);
  const o = row as Record<string, unknown>;
  if (base === null || !isText(o.documentId) || !isText(o.studentId) || !(o.answeredBy === null || isText(o.answeredBy))) return null;
  return { ...base, documentId: o.documentId, studentId: o.studentId, answeredBy: o.answeredBy as string | null };
}

const fail = (status: number): { kind: "signedOut" } | { kind: "forbidden" } | { kind: "notFound" } | { kind: "unavailable" } =>
  status === 401 ? { kind: "signedOut" } : status === 403 ? { kind: "forbidden" } : status === 404 ? { kind: "notFound" } : { kind: "unavailable" };

export async function readTeacherObjections(call: Call, assignmentId: string): Promise<ObjectionsList> {
  try {
    const r = await call("teacher.assessment-objections.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!r.ok) return fail(r.status);
    const rows = r.body?.objections;
    if (!Array.isArray(rows)) return { kind: "unavailable" };
    const objections: TeacherObjection[] = [];
    for (const row of rows) {
      const o = teacherRow(row);
      if (o === null) return { kind: "unavailable" };
      objections.push(o);
    }
    return { kind: "ready", objections };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The criteria titles of the assignment's rubric by id; empty when the read fails (the list then names no criterion). */
export async function readCriterionTitles(call: Call, assignmentId: string): Promise<ReadonlyMap<string, string>> {
  try {
    const r = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
    return r.ok ? new Map(r.body.criteria.map((c) => [c.id, c.title])) : new Map();
  } catch {
    return new Map();
  }
}

export async function answerObjection(call: Call, assignmentId: string, objectionId: string, draft: AnswerDraft): Promise<AnswerOutcome> {
  if (!validText(draft.text)) return { kind: "invalid" };
  try {
    const r = await call("teacher.assessment-objection-answer.post", {
      params: { assignmentId, objectionId }, query: undefined,
      body: draft.outcome === "answered" ? { outcome: "answered", text: draft.text }
        : { outcome: "corrected", text: draft.text, correctedPublicationId: draft.correctedPublicationId },
    });
    if (r.ok) {
      const o = teacherRow(r.body?.objection);
      const same = o !== null && o.id === objectionId && o.state === draft.outcome && o.answer === draft.text
        && (draft.outcome === "answered" || o.correctedPublicationId === draft.correctedPublicationId);
      return same ? { kind: "recorded", objection: o } : { kind: "unconfirmed" };
    }
    if (r.status === 409) return { kind: "conflict" };
    if (r.status === 400 || r.status === 413 || r.status === 415 || r.status === 422 || r.code === "client_rejected") return { kind: "invalid" };
    return writeOutcome(r).kind === "unconfirmed" ? { kind: "unconfirmed" } : fail(r.status);
  } catch {
    return { kind: "unconfirmed" };
  }
}

/** The assignment a work belongs to (teacher.work.get); a foreign or unknown work is a 404 here as on every route. */
export async function readWorkAssignment(call: Call, documentId: string): Promise<{ kind: "ready"; assignmentId: string } | Exclude<ObjectionsList, { kind: "ready" }>> {
  try {
    const r = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!r.ok) return fail(r.status);
    return r.body.documentId === documentId && isText(r.body.assignmentId) ? { kind: "ready", assignmentId: r.body.assignmentId } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
