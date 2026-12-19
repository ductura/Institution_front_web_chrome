/**
 * "Moja arhiva" (NF-S-ARHIVA-WEB; NF-S-ARHIVA-SRV, NF-S-IZVOZ-SVE-SRV).
 *
 * student.archive.get lists the caller's own works, also of a closed course, with the day the
 * retention period deletes each. student.data-exports.post asks for the package of all the caller's
 * own works; its one-time token is returned only in that answer, and the state is followed in
 * institution.student-data-exports.get (listStudentDataExports), which lists the caller's own.
 * Every call goes through createApi, which checks the answer against the contract. Never throws.
 */

import { createApi, type ApiResult, type Input } from "./api";

export type ArchiveSubmission = { readonly submittedAt: string; readonly afterDeadline: boolean; readonly withdrawn: boolean };
export type ArchiveWork = {
  readonly workId: string;
  readonly assignmentId: string;
  readonly assignmentTitle: string;
  readonly courseId: string;
  readonly courseName: string;
  readonly academicYear: string;
  readonly submissions: readonly ArchiveSubmission[];
  /** YYYY-MM-DD (UTC), or null while the retention period of the work is not decided. */
  readonly deletesOn: string | null;
};

export type ArchiveFailed = "signedOut" | "denied" | "unavailable";
/** One object per failure, so a check of `kind` narrows the outcome. */
type Failed<K extends string> = K extends string ? { readonly kind: K } : never;
export type ArchiveOutcome = { readonly kind: "ok"; readonly works: readonly ArchiveWork[] } | Failed<ArchiveFailed>;
/** `open`: an export of the caller is already open (409); `limit`: three requests in 24 hours (429). */
export type OwnExportOutcome =
  | { readonly kind: "ok"; readonly exportId: string; readonly token: string }
  | Failed<ArchiveFailed | "open" | "limit">;

type ArchiveOperation = "student.archive.get" | "student.data-exports.post";
/** The part of createApi the archive uses; a test hands in its own. */
export type ArchiveCall = <Id extends ArchiveOperation>(id: Id, input: Input<Id>) => Promise<ApiResult<Id>>;
export const archiveCall = (): ArchiveCall => createApi();

const failed = (status: number): Failed<ArchiveFailed> =>
  (status === 401 ? { kind: "signedOut" } : status === 403 ? { kind: "denied" } : { kind: "unavailable" });

/** student.archive.get. A work listed twice makes the answer unavailable, never a list the page cannot vouch for. */
export async function readArchive(call: ArchiveCall = archiveCall()): Promise<ArchiveOutcome> {
  try {
    const result = await call("student.archive.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return failed(result.status);
    const works = result.body.works.map((w) => ({
      workId: w.workId, assignmentId: w.assignmentId, assignmentTitle: w.assignmentTitle, courseId: w.courseId,
      courseName: w.courseName, academicYear: w.academicYear, submissions: w.submissions, deletesOn: w.deletesOn,
    }));
    return new Set(works.map((w) => w.workId)).size === works.length ? { kind: "ok", works } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** student.data-exports.post: the package of all the caller's own works. Exactly {} is sent. */
export async function requestOwnExport(call: ArchiveCall = archiveCall()): Promise<OwnExportOutcome> {
  try {
    const result = await call("student.data-exports.post", { params: undefined, query: undefined, body: {} });
    if (result.ok) return { kind: "ok", exportId: result.body.exportId, token: result.body.token };
    if (result.status === 409) return { kind: "open" };
    if (result.status === 429) return { kind: "limit" };
    return failed(result.status);
  } catch {
    return { kind: "unavailable" };
  }
}
