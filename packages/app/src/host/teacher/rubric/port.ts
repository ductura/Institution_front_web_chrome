// WEB-V17-RUBRIC-FORM: the one route the rubric field uses, through the shared client (no direct network calls).
import type { createApi } from "@/client/api";

import { writeOutcome } from "../../shared/actions/write-outcome";
import { toCriteria, toScale, withScale, type Rubric, type RubricCriterion, type ScaleEntry } from "./rubric-model";

export type Call = ReturnType<typeof createApi>;
/** "none": no rubric was chosen, nothing was sent. "conflict": the server holds another version (409). */
export type SaveOutcome = "saved" | "none" | "conflict" | "signedOut" | "failed" | "unconfirmed";

/**
 * teacher.assignment-rubric.put for a freshly created assignment (expectedVersion 0). Saved only when the answer
 * repeats the criteria that were sent; an invalid or empty rubric sends nothing.
 */
export async function saveRubric(call: Call, assignmentId: string, rubric: Rubric, expectedVersion = 0): Promise<SaveOutcome> {
  const criteria = toCriteria(rubric);
  if (criteria === null) return "none";
  try {
    const result = await call("teacher.assignment-rubric.put", { params: { assignmentId }, query: undefined, body: { expectedVersion, criteria, ...scaleOfNew(rubric) } });
    if (writeOutcome(result).kind === "unconfirmed") return "unconfirmed";
    if (!result.ok) return result.status === 401 ? "signedOut" : result.status === 409 ? "conflict" : "failed";
    return result.body.criteria.length === criteria.length && result.body.criteria.every((c, i) => c.id === criteria[i]!.id) ? "saved" : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

const scaleOfNew = (rubric: Rubric) => {
  const scale = toScale(rubric);
  return scale.length > 0 ? { scale } : {};
};

/** teacher.assignment-rubric-scale.get for the version that was read; null when it is not known. */
async function readScale(call: Call, assignmentId: string, version: number): Promise<readonly ScaleEntry[] | null> {
  try {
    const result = await call("teacher.assignment-rubric-scale.get", { params: { assignmentId }, query: undefined, body: undefined });
    return result.ok && result.body.version === version && Array.isArray(result.body.scale) ? result.body.scale : null;
  } catch {
    return null;
  }
}

const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);

/** The assignment's latest rubric. "empty" is version 0 or no criteria; a refusal is never an empty rubric. */
export type RubricRead =
  /** scaleKnown false: the weights and points were not read, so a replacement must leave them as they are. */
  | { kind: "ready"; version: number; rubric: Rubric; scaleKnown: boolean }
  | { kind: "empty"; version: number }
  | { kind: "signedOut" | "notFound" | "unavailable" };

/** teacher.assignment-rubric.get, turned into the form's model; a criterion without exactly three levels is unavailable. */
export async function readRubric(call: Call, assignmentId: string): Promise<RubricRead> {
  try {
    const result = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) {
      if (result.status === 401 || SIGNED_OUT.has(result.code)) return { kind: "signedOut" };
      return result.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
    }
    const rubric: RubricCriterion[] = [];
    for (const c of result.body.criteria) {
      const [a, b, d] = c.levels;
      if (a === undefined || b === undefined || d === undefined || c.levels.length !== 3) return { kind: "unavailable" };
      rubric.push({ id: c.id, title: c.title, levels: [a, b, d] });
    }
    if (rubric.length === 0) return { kind: "empty", version: result.body.version };
    const scale = await readScale(call, assignmentId, result.body.version);
    return { kind: "ready", version: result.body.version, rubric: scale === null ? rubric : withScale(rubric, scale), scaleKnown: scale !== null };
  } catch {
    return { kind: "unavailable" };
  }
}

export type ReplaceOutcome = { kind: "saved"; version: number } | { kind: "none" | "conflict" | "signedOut" | "failed" | "unconfirmed" };

/**
 * teacher.assignment-rubric.put with the version the teacher last saw. A 409 means another version exists: nothing is
 * overwritten and the caller reads the rubric again. Saved only when the answer repeats the criteria that were sent.
 */
export async function replaceRubric(call: Call, assignmentId: string, rubric: Rubric, expectedVersion: number, scaleKnown = true): Promise<ReplaceOutcome> {
  const criteria = toCriteria(rubric);
  if (criteria === null) return { kind: "none" };
  // Left out, the criteria that stay keep theirs; an empty list removes them.
  const scale = scaleKnown ? { scale: toScale(rubric) } : {};
  try {
    const result = await call("teacher.assignment-rubric.put", { params: { assignmentId }, query: undefined, body: { expectedVersion, criteria, ...scale } });
    if (writeOutcome(result).kind === "unconfirmed") return { kind: "unconfirmed" };
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : result.status === 409 ? "conflict" : "failed" };
    const same = result.body.criteria.length === criteria.length && result.body.criteria.every((c, i) => c.id === criteria[i]!.id);
    return same ? { kind: "saved", version: result.body.version } : { kind: "unconfirmed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}

export type SourceAssignment = { id: string; label: string };
export type SourcesRead = { kind: "ready"; assignments: SourceAssignment[] } | { kind: "signedOut" | "notTeacher" | "unavailable" };

/** The teacher's other assignments, from teacher.courses.get (course name and assignment title; the current one left out). */
export async function readSources(call: Call, exceptAssignmentId: string | undefined): Promise<SourcesRead> {
  try {
    const result = await call("teacher.courses.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return result.status === 401 ? { kind: "signedOut" } : result.status === 403 ? { kind: "notTeacher" } : { kind: "unavailable" };
    const except = exceptAssignmentId?.toLowerCase();
    return {
      kind: "ready",
      assignments: result.body.courses.flatMap((course) => course.assignments
        .filter((a) => a.id.toLowerCase() !== except)
        .map((a) => ({ id: a.id, label: `${course.name}: ${a.title}` }))),
    };
  } catch {
    return { kind: "unavailable" };
  }
}
