// D-332: a submitted work keeps the citation style of the moment it was submitted. The server names it for every
// submission of a work; the answer is matched by submissionId, never by the round's number or the revision.
export type SubmissionStyle =
  | { readonly kind: "ready"; readonly citationStyle: string }
  | { readonly kind: "failed" }
  | { readonly kind: "signedOut" };

type StylesAnswer =
  | { readonly ok: true; readonly body: { readonly submissions: readonly { readonly submissionId: string; readonly citationStyle: string }[] } }
  | { readonly ok: false; readonly status: number };

interface StylesInputs {
  "teacher.work-submission-citation-styles.get": { readonly documentId: string };
  "student.assignment-submission-citation-styles.get": { readonly assignmentId: string };
}

export type SubmissionStylesCall = <Id extends keyof StylesInputs>(
  id: Id,
  input: { readonly params: StylesInputs[Id]; readonly query: undefined; readonly body: undefined },
) => Promise<StylesAnswer>;

/** The style of one submission in the list; a submission the server does not name is a failed read, not a default. */
async function styleIn(answering: () => Promise<StylesAnswer>, submissionId: string): Promise<SubmissionStyle> {
  try {
    const answer = await answering();
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "failed" };
    const found = answer.body.submissions.find((entry) => entry.submissionId === submissionId);
    return found === undefined ? { kind: "failed" } : { kind: "ready", citationStyle: found.citationStyle };
  } catch {
    return { kind: "failed" };
  }
}

export const readTeacherSubmissionStyle = (call: SubmissionStylesCall, documentId: string, submissionId: string): Promise<SubmissionStyle> =>
  styleIn(() => call("teacher.work-submission-citation-styles.get", { params: { documentId }, query: undefined, body: undefined }), submissionId);

export const readStudentSubmissionStyle = (call: SubmissionStylesCall, assignmentId: string, submissionId: string): Promise<SubmissionStyle> =>
  styleIn(() => call("student.assignment-submission-citation-styles.get", { params: { assignmentId }, query: undefined, body: undefined }), submissionId);
