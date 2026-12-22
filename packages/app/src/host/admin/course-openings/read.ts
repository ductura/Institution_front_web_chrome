import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { failed, readAdminCourses, type Read } from "../../institution/reads";
import { settleWrite, type WriteOutcome } from "../../shared/actions/write-outcome";
import type { MergeTarget, Opening } from "./model";

const LIST = "institution.admin-course-openings.get";
const DECIDE = "institution.admin-course-opening-resolution.post";

export type OpeningsRead = Read<{ openings: readonly Opening[]; truncated: boolean }>;

/** The opened courses of the institution; one attempt, never a retry. */
export async function readOpenings(options: ApiOptions = {}): Promise<OpeningsRead> {
  let result: ApiResult<typeof LIST>;
  try {
    result = await createApi(options)(LIST, { params: undefined, query: {}, body: undefined });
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Keeps a course or merges it into another. "Done" only when the server answers 200 with the same course and
 * resolution; a 200 about anything else leaves the decision unconfirmed.
 */
export async function decide(courseId: string, decision: Decision, options: ApiOptions = {}): Promise<WriteOutcome> {
  if (!UUID.test(courseId) || (decision.resolution === "merged" && !UUID.test(decision.targetCourseId))) {
    return { kind: "refused", status: 422, code: "client_rejected" };
  }
  const body = decision.resolution === "kept"
    ? { resolution: "kept" as const, targetCourseId: null }
    : { resolution: "merged" as const, targetCourseId: decision.targetCourseId };
  return settleWrite(async () => {
    const result = await createApi(options)(DECIDE, { params: { courseId }, query: undefined, body });
    if (result.ok && (result.body.courseId !== courseId || result.body.resolution !== decision.resolution)) throw new Error("unexpected answer");
    return result;
  });
}
