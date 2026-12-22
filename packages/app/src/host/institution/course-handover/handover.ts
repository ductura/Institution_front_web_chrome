/**
 * ARH-D4: the administrator hands a course over to any teacher of the institution, over the contract
 * (institution.admin-course-handover.post). One attempt per call and never a retry; an answer that does not prove the
 * change is "unknown", and the screen asks to check.
 */

import { createApi, type ApiOptions } from "@/client/api";

import { gateOf, secondFactorPort, type Gate } from "../../auth/second-factor";
import { settleWrite } from "../../shared/actions/write-outcome";
import { failed, invalidInput, readAdminCourses, type InstitutionCourse, type PersonName, type Read } from "../reads";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HandoverOutcome =
  | { readonly kind: "done" | "unchanged" } // 200: handed over now, or the person already held the course
  | { readonly kind: "signedOut" | "notFound" | "changed" | "invalid" | "unknown" }
  /** What the second factor still asks of this session after a 403; "pass" is a plain refusal. */
  | { readonly kind: "refused"; readonly gate: Gate };

export type InstitutionTeacher = { readonly personId: string; readonly name: PersonName };

const sortName = (name: PersonName) => (name === null ? "" : `${name.familyName} ${name.givenName}`);

/** Every teacher of the institution by surname. The server records each read, so it is called only when the handover opens. */
export async function readInstitutionTeachers(options: ApiOptions = {}): Promise<Read<readonly InstitutionTeacher[]>> {
  try {
    const result = await createApi(options)("institution.access-list.get", { params: undefined, query: {}, body: undefined });
    if (!result.ok) return { kind: failed(result.status) };
    const people = new Map<string, InstitutionTeacher>();
    for (const { personId, name, role } of result.body.entries) if (role === "teacher") people.set(personId, { personId, name });
    return {
      kind: "ok",
      value: [...people.values()].sort((a, b) => Number(a.name === null) - Number(b.name === null) || sortName(a.name).localeCompare(sortName(b.name), "hr")),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Whom the course can go to: anyone but the present holder, whether or not they are in the team. */
export function handoverCandidates(course: InstitutionCourse, teachers: readonly InstitutionTeacher[]): readonly InstitutionTeacher[] {
  return teachers.filter((teacher) => teacher.personId !== course.holder?.personId);
}

export async function handOverCourse(course: InstitutionCourse, year: string, holderId: string, options: ApiOptions = {}): Promise<HandoverOutcome> {
  if (!UUID.test(course.courseId) || !UUID.test(holderId)) return { kind: "invalid" };
  const outcome = await settleWrite(() => createApi(options)("institution.admin-course-handover.post", { params: { courseId: course.courseId }, query: undefined, body: { holderId, expectedHolderId: course.holder?.personId ?? null } }));
  if (outcome.kind === "unconfirmed") return { kind: "unknown" };
  if (outcome.kind === "done") return { kind: outcome.result.body.handedOver ? "done" : "unchanged" };
  if (outcome.status === 401) return { kind: "signedOut" };
  // The client does not expose why a 403 came, so the second factor itself is read.
  if (outcome.status === 403) return { kind: "refused", gate: gateOf(await secondFactorPort(createApi(options)).read()) };
  if (outcome.status === 404) return { kind: "notFound" };
  if (outcome.status === 409) return settledBy(course.courseId, year, holderId, options);
  return { kind: invalidInput(outcome.status) ? "invalid" : "unknown" };
}

/** A 409 says that the course has another holder than the screen showed: this very handover, already done, or somebody else's. */
async function settledBy(courseId: string, year: string, holderId: string, options: ApiOptions): Promise<HandoverOutcome> {
  const read = await readAdminCourses(year, options);
  if (read.kind !== "ok") return { kind: read.kind === "signedOut" ? "signedOut" : "unknown" };
  return { kind: read.value.find((course) => course.courseId === courseId)?.holder?.personId === holderId ? "done" : "changed" };
}
