/**
 * ARH-D4: the administrator hands a course over to a teacher of its team, over the contract
 * (institution.admin-course-handover.post). One attempt per call and never a retry; an answer that does not prove the
 * change is "unknown", and the screen asks to check.
 */

import { createApi, type ApiOptions } from "@/client/api";

import { gateOf, secondFactorPort, type Gate } from "../../auth/second-factor";
import type { InstitutionCourse, TeacherRoles } from "../reads";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HandoverOutcome =
  | { readonly kind: "done" | "unchanged" } // 200: handed over now, or the person already held the course
  | { readonly kind: "signedOut" | "notFound" | "invalid" | "unknown" }
  /** What the second factor still asks of this session after a 403; "pass" is a plain refusal. */
  | { readonly kind: "refused"; readonly gate: Gate };

/** The team members the server can accept: confirmed teachers other than the present holder. */
export function handoverCandidates(course: InstitutionCourse, teachers: TeacherRoles["confirmed"]): InstitutionCourse["team"] {
  const confirmed = new Set(teachers.map((teacher) => teacher.personId));
  return course.team.filter((member) => confirmed.has(member.personId) && member.personId !== course.holder?.personId);
}

export async function handOverCourse(courseId: string, holderId: string, options: ApiOptions = {}): Promise<HandoverOutcome> {
  if (!UUID.test(courseId) || !UUID.test(holderId)) return { kind: "invalid" };
  try {
    const result = await createApi(options)("institution.admin-course-handover.post", { params: { courseId }, query: undefined, body: { holderId } });
    if (result.ok) return { kind: result.body.handedOver ? "done" : "unchanged" };
    if (result.status === 401) return { kind: "signedOut" };
    // The client does not expose why a 403 came, so the second factor itself is read.
    if (result.status === 403) return { kind: "refused", gate: gateOf(await secondFactorPort(createApi(options)).read()) };
    if (result.status === 404) return { kind: "notFound" };
    return { kind: [400, 413, 415, 422].includes(result.status) ? "invalid" : "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}
