// NF-N-PRIGOVOR-WEB: the student's objection to a published assessment, through the contract only
// (student.assessment-objections.get / student.assessment-objection.post). A state is shown only from an answer that
// proves it (B-6): a filed objection counts when the server's answer repeats what was sent. Refusals are never an
// empty answer. Nothing here is a number, a rank or a sum.
import type { createApi } from "@/client/api";

type Api = ReturnType<typeof createApi>;

/** Longest text of one objection, in code points (the contract's limit). */
export const OBJECTION_MAX = 2000;

export type ObjectionState = "received" | "answered" | "corrected";
export type Objection = {
  readonly id: string; readonly publicationId: string; readonly criterionId: string | null; readonly text: string;
  readonly state: ObjectionState; readonly answer: string | null; readonly correctedPublicationId: string | null;
  readonly createdAt: string; readonly answeredAt: string | null;
};
export type ObjectionWindow = { readonly publicationId: string; readonly openUntil: string; readonly open: boolean };

export type ObjectionsRead =
  | { readonly kind: "ready"; readonly window: ObjectionWindow | null; readonly objections: readonly Objection[] }
  | { readonly kind: "signedOut" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" };

export type FileInput = { readonly publicationId: string; readonly criterionId: string | null; readonly text: string };
export type FileOutcome =
  | { readonly kind: "filed"; readonly objection: Objection }
  /** 409 not_open: the period has ended (the server decides, not the clock of this page). */
  | { readonly kind: "closed" }
  /** 409 conflict: the state changed since the page read it. */
  | { readonly kind: "conflict" }
  | { readonly kind: "invalid" } | { readonly kind: "signedOut" } | { readonly kind: "notFound" } | { readonly kind: "unavailable" };

export function textLength(text: string): number {
  let n = 0;
  for (const _ of text) n += 1;
  return n;
}
/** A text the route can take: not blank, at most OBJECTION_MAX code points. */
export function validText(text: string): boolean {
  return text.trim().length > 0 && textLength(text) <= OBJECTION_MAX;
}

const STATES: readonly string[] = ["received", "answered", "corrected"];
const isIso = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const orNull = (v: unknown, ok: (x: unknown) => boolean): boolean => v === null || ok(v);
const isText = (v: unknown): v is string => typeof v === "string" && v !== "";

/** The wire row as an Objection, or null when its shape is not what the contract promises (then the read is "unavailable"). */
export function objectionOf(row: unknown): Objection | null {
  const o = row as Record<string, unknown> | null;
  if (typeof o !== "object" || o === null) return null;
  const sound = isText(o.id) && isText(o.publicationId) && orNull(o.criterionId, isText) && isText(o.text)
    && typeof o.state === "string" && STATES.includes(o.state) && orNull(o.answer, isText)
    && orNull(o.correctedPublicationId, isText) && isIso(o.createdAt) && orNull(o.answeredAt, isIso);
  if (!sound) return null;
  // An answered objection has an answer and a date; a received one has neither: a mixed row is no state this page knows.
  const answered = o.state !== "received";
  if (answered !== (o.answer !== null) || answered !== (o.answeredAt !== null)) return null;
  if ((o.state === "corrected") !== (o.correctedPublicationId !== null)) return null;
  return {
    id: o.id as string, publicationId: o.publicationId as string, criterionId: o.criterionId as string | null, text: o.text as string,
    state: o.state as ObjectionState, answer: o.answer as string | null, correctedPublicationId: o.correctedPublicationId as string | null,
    createdAt: o.createdAt as string, answeredAt: o.answeredAt as string | null,
  };
}

/** Alphabetical by the criterion's title, the whole assessment first, then by the day filed (never by anything about the work). */
export function sortObjections<T extends Objection>(rows: readonly T[], titleOf: (criterionId: string) => string): readonly T[] {
  const key = (o: T) => (o.criterionId === null ? "" : titleOf(o.criterionId));
  return [...rows].sort((a, b) => key(a).localeCompare(key(b), "hr") || a.createdAt.localeCompare(b.createdAt));
}

export async function readObjections(call: Api, documentId: string): Promise<ObjectionsRead> {
  let r;
  try {
    r = await call("student.assessment-objections.get", { params: { documentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (!r.ok) {
    if (r.status === 401 || r.code === "unauthorized" || r.code === "session_expired") return { kind: "signedOut" };
    return r.status === 404 || r.code === "not_found" ? { kind: "notFound" } : { kind: "unavailable" };
  }
  const w = r.body?.window;
  const rows = r.body?.objections;
  if (!Array.isArray(rows) || rows.length > 20) return { kind: "unavailable" };
  const period = w === null ? null : (typeof w === "object" && isText(w.publicationId) && isIso(w.openUntil) && typeof w.open === "boolean"
    ? { publicationId: w.publicationId, openUntil: w.openUntil, open: w.open } : undefined);
  if (period === undefined) return { kind: "unavailable" };
  const objections: Objection[] = [];
  for (const row of rows) {
    const o = objectionOf(row);
    if (o === null) return { kind: "unavailable" };
    objections.push(o);
  }
  return { window: period, kind: "ready", objections };
}

/** student.assessment-objection.post; "filed" only when the answer repeats the publication, the criterion and the text that were sent. */
export async function fileObjection(call: Api, documentId: string, input: FileInput): Promise<FileOutcome> {
  if (!validText(input.text)) return { kind: "invalid" };
  let r;
  try {
    r = await call("student.assessment-objection.post", {
      params: { documentId }, query: undefined,
      body: { publicationId: input.publicationId, text: input.text, criterionId: input.criterionId, nodeId: null },
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (r.ok) {
    const o = objectionOf(r.body?.objection);
    const same = o !== null && o.publicationId === input.publicationId && o.criterionId === input.criterionId
      && o.text === input.text && o.state === "received";
    return same ? { kind: "filed", objection: o } : { kind: "unavailable" };
  }
  switch (r.status) {
    case 401: return { kind: "signedOut" };
    case 404: return { kind: "notFound" };
    case 409: return r.code === "not_open" ? { kind: "closed" } : { kind: "conflict" };
    case 400: case 413: case 415: case 422: return { kind: "invalid" };
    default: return r.code === "client_rejected" ? { kind: "invalid" } : { kind: "unavailable" };
  }
}
