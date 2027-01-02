// WEB-V17-RUBRIC-STUDENT: the reads of the card, through the contract only (student.assignment-rubric.get and,
// for the teacher's weights and points (OC-4), student.assignment-rubric-scale.get).
// A refusal is never an empty answer: "not found" (another course's, a not enrolled or an unknown assignment
// read the same), "signed out" and "unavailable" are states of their own, and a rubric without criteria is
// "empty", also its own state.
import type { createApi } from "@/client/api";

type Api = ReturnType<typeof createApi>;

export type RubricLevel = { readonly label: string; readonly descriptor: string };
export type RubricCriterion = { readonly id: string; readonly title: string; readonly levels: readonly RubricLevel[] };
export type RubricScale = readonly { readonly id: string; readonly weight: number | null; readonly points: readonly number[] | null }[];
export type RubricRead =
  | { readonly kind: "ok"; readonly version: number; readonly criteria: readonly RubricCriterion[];
      /** Empty for a rubric of words; left out when not known, so the card claims neither. */
      readonly scale?: RubricScale }
  | { readonly kind: "empty" }
  | { readonly kind: "notFound" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);

async function readScale(call: Api, assignmentId: string, version: number): Promise<RubricScale | null> {
  try {
    const r = await call("student.assignment-rubric-scale.get", { params: { assignmentId }, query: undefined, body: undefined });
    return r.ok && r.body.version === version && Array.isArray(r.body.scale) ? r.body.scale : null;
  } catch {
    return null;
  }
}

export async function readRubric(call: Api, assignmentId: string): Promise<RubricRead> {
  let r;
  try {
    r = await call("student.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (r.ok) return r.body.criteria.length === 0 ? { kind: "empty" } : { kind: "ok", version: r.body.version, criteria: r.body.criteria };
  if (SIGNED_OUT.has(r.code)) return { kind: "signedOut" };
  return r.status === 404 || r.code === "not_found" ? { kind: "notFound" } : { kind: "unavailable" };
}

/** The card's read: the rubric and, for a stored one, the numbers written beside it. */
export async function readScaledRubric(call: Api, assignmentId: string): Promise<RubricRead> {
  const read = await readRubric(call, assignmentId);
  if (read.kind !== "ok" || read.version === 0) return read;
  const scale = await readScale(call, assignmentId, read.version);
  return scale === null ? read : { ...read, scale };
}
