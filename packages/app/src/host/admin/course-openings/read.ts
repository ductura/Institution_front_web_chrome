import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { failed, readAdminCourses, type FailedKind, type Read } from "../../institution/reads";
import type { MergeTarget, Opening } from "./model";

const LIST = "institution.admin-course-openings.get";
const DECIDE = "institution.admin-course-opening-resolution.post";

export type OpeningsRead = Read<{ openings: readonly Opening[]; truncated: boolean }>;

/** The opened courses of the institution; one attempt, never a retry. */
export async function readOpenings(options: ApiOptions = {}): Promise<OpeningsRead> {
  let result: ApiResult<typeof LIST>;
  try {
    result = await createApi(options)(LIST, { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: failed(result.status) };
  return { kind: "ok", value: { openings: result.body.courses, truncated: result.body.truncated } };
}

/** The courses of one academic year a course can be merged into. */
export async function readTargets(year: string, options: ApiOptions = {}): Promise<Read<readonly MergeTarget[]>> {
  const courses = await readAdminCourses(year, options);
  return courses.kind === "ok" ? { kind: "ok", value: courses.value.map((c) => ({ courseId: c.courseId, name: c.name })) } : courses;
}

export type Decision = { resolution: "kept" } | { resolution: "merged"; targetCourseId: string };
export type DecisionOutcome =
  | { kind: "decided" }
  | { kind: "forbidden" | "conflict" | "notFound" | "invalid" | "signedOut" | "unavailable" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keeps a course or merges it into another. Nothing is "decided" unless the server answers 200 with the
 * same course and resolution; any other answer is shown as what it is (403, 409, 404, 422).
 */
export async function decide(courseId: string, decision: Decision, options: ApiOptions = {}): Promise<DecisionOutcome> {
  if (!UUID.test(courseId) || (decision.resolution === "merged" && !UUID.test(decision.targetCourseId))) return { kind: "invalid" };
  const body = decision.resolution === "kept"
    ? { resolution: "kept" as const, targetCourseId: null }
    : { resolution: "merged" as const, targetCourseId: decision.targetCourseId };
  let result: ApiResult<typeof DECIDE>;
  try {
    result = await createApi(options)(DECIDE, { params: { courseId }, query: undefined, body });
  } catch {
    return { kind: "unavailable" };
  }
  if (result.ok) return result.body.courseId === courseId && result.body.resolution === decision.resolution ? { kind: "decided" } : { kind: "unavailable" };
  switch (result.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "notFound" };
    case 409: return { kind: "conflict" };
    case 400: case 413: case 415: case 422: return { kind: "invalid" };
    default: return { kind: "unavailable" };
  }
}

export type { FailedKind };
