// D-332: a submitted work keeps the citation style of the moment it was submitted. The server names it for every
// submission of a work; the answer is matched by submissionId, never by the round's number or the revision.
import type { ApiResult } from "@/client/api";
import type { ApiCall } from "./api-call";

/** R-189: the application that took the submission. Null: not recorded, or hidden with the names of an anonymous assignment. */
export type SubmissionBuild = { readonly apiVersion: string | null; readonly componentsSha256: string | null };

export type SubmissionStyle =
  // printVersion null: something was recorded with the submission that is no version; absent: an older server.
  | { readonly kind: "ready"; readonly citationStyle: string; readonly printVersion?: number | null; readonly build?: SubmissionBuild }
  | { readonly kind: "failed" }
  | { readonly kind: "signedOut" };

const TEACHER = "teacher.work-submission-citation-styles.get";
const STUDENT = "student.assignment-submission-citation-styles.get";
export type SubmissionStylesCall = ApiCall<typeof TEACHER | typeof STUDENT>;
type StylesAnswer = ApiResult<typeof TEACHER> | ApiResult<typeof STUDENT>;

/** The style of one submission in the list; a submission the server does not name is a failed read, not a default. */
async function styleIn(answering: () => Promise<StylesAnswer>, submissionId: string): Promise<SubmissionStyle> {
  try {
    const answer = await answering();
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "failed" };
    const matches = answer.body.submissions.filter((entry) => entry.submissionId === submissionId);
    if (!submissionId || matches.length !== 1) return { kind: "failed" };
    const { citationStyle, printVersion, apiVersion, componentsSha256 } = matches[0]!;
    if (printVersion != null && (!Number.isSafeInteger(printVersion) || printVersion < 1)) return { kind: "failed" };
    return {
      kind: "ready", citationStyle,
      ...(printVersion === undefined ? {} : { printVersion }),
      // An older server sends neither field: nothing is claimed about the record then.
      ...(apiVersion === undefined ? {} : { build: { apiVersion, componentsSha256: componentsSha256 ?? null } }),
    };
  } catch {
    return { kind: "failed" };
  }
}

export const readTeacherSubmissionStyle = (call: SubmissionStylesCall, documentId: string, submissionId: string): Promise<SubmissionStyle> =>
  styleIn(() => call(TEACHER, { params: { documentId }, query: undefined, body: undefined }), submissionId);

export const readStudentSubmissionStyle = (call: SubmissionStylesCall, assignmentId: string, submissionId: string): Promise<SubmissionStyle> =>
  styleIn(() => call(STUDENT, { params: { assignmentId }, query: undefined, body: undefined }), submissionId);
