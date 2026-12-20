// NF-N-ISVU-OCJ-WEB: the grade export over the contract (only ApiOperationId routes, one attempt per call).
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import type { GradeStudent } from "./grade-model";

type Students = Extract<ApiResult<"teacher.course-students.get">, { ok: true }>["body"];
type Preview = Extract<ApiResult<"teacher.isvu-grades-preview.post">, { ok: true }>["body"];
type Confirmed = Extract<ApiResult<"teacher.isvu-grades-confirm.post">, { ok: true }>["body"];

/** Only what the screen needs; a student whose name the server withholds (null) has empty names and reads as unnamed. */
export type CourseStudent = GradeStudent;
export type ExportPreview = Preview;
export type ExportResult = Confirmed;

/** "disabled" = 503 disabled (source off); "expired" = 410; "alreadyConfirmed" = 409; "unavailable" = anything unclear (network, 5xx, 4xx not named). */
export type Failure = "signedOut" | "forbidden" | "disabled" | "expired" | "alreadyConfirmed" | "notFound" | "unavailable";
export type Outcome<T> = { kind: "ok"; value: T } | { kind: Failure };

const failure = (status: number, code: string): Failure => {
  if (status === 401) return "signedOut";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409 && code === "already_confirmed") return "alreadyConfirmed";
  if (status === 410) return "expired";
  if (status === 503 && code === "disabled") return "disabled";
  return "unavailable";
};

const toStudent = (s: Students["students"][number]): CourseStudent => ({ studentId: s.studentId, givenName: s.givenName ?? "", familyName: s.familyName ?? "" });

/** The students of the course (the server decides who the teacher may see). */
export async function readStudents(courseId: string, options?: ApiOptions): Promise<Outcome<readonly CourseStudent[]>> {
  try {
    const call = createApi(options);
    const answer = await call("teacher.course-students.get", { params: { courseId }, query: undefined, body: undefined });
    return answer.ok ? { kind: "ok", value: answer.body.students.map(toStudent) } : { kind: failure(answer.status, answer.code) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Preview of the export; nothing is sent and no grade is kept by this call. */
export async function previewExport(
  courseId: string, sourceCourseKey: string, grades: readonly { readonly studentId: string; readonly grade: number }[], options?: ApiOptions,
): Promise<Outcome<ExportPreview>> {
  try {
    const call = createApi(options);
    const answer = await call("teacher.isvu-grades-preview.post", {
      params: { courseId }, query: undefined, body: { sourceCourseKey, grades: grades.map((g) => ({ studentId: g.studentId, grade: g.grade })) },
    });
    return answer.ok ? { kind: "ok", value: answer.body } : { kind: failure(answer.status, answer.code) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Confirms a preview the teacher has seen. The same requestKey is sent again after an unclear answer (the server replays). */
export async function confirmExport(courseId: string, exportId: string, requestKey: string, options?: ApiOptions): Promise<Outcome<ExportResult>> {
  try {
    const call = createApi(options);
    const answer = await call("teacher.isvu-grades-confirm.post", { params: { courseId, exportId }, query: undefined, body: { requestKey } });
    return answer.ok ? { kind: "ok", value: answer.body } : { kind: failure(answer.status, answer.code) };
  } catch {
    return { kind: "unavailable" };
  }
}
