// Teacher side of the interview preparation (SRV-1530, N-14): one function per operation of the
// generated contract. Every function answers with a closed outcome and never throws; there is
// deliberately no field for an outcome, grade, sanction or suspicion.
import { answerWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { createApi, type ApiOptions, type ApiResult, type Input } from "./api";

type Body<T> = Extract<T, { ok: true }> extends { body: infer Shape } ? Shape : never;
export type InterviewPreparation = Body<ApiResult<"work.interview.get">>;
export type InterviewQuestion = InterviewPreparation["questions"][number];
export type InterviewAppointmentInput = Input<"work.interview-appointment.put">["body"];
export type InterviewSuggestions = Body<ApiResult<"work.interview-question-suggestions.post">>;

export type InterviewOutcome<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "conflict" }
  | { readonly kind: "rejected" }
  | { readonly kind: "unavailable" };

export type InterviewExplanation = Body<ApiResult<"work.interview-explanations.post">>;
/** The student's read: before the invitation the server answers 403, which is its own state, not an error. */
export type StudentInterviewOutcome<T> = InterviewOutcome<T> | { readonly kind: "notInvited" };

type Request<T> = () => Promise<{ ok: true; body: T } | { ok: false; status: number; code: string }>;

/**
 * An answer after which nothing was written: the request never left, or the server refused it. For a write, every
 * other failure is "unavailable": the server may have written it, and the page must say so, not that it failed.
 */
const refusedWrite = (answer: { status: number; code: string }): boolean =>
  answer.status === 403 || answer.status === 429 || (answer.status === 0 && answer.code === "client_rejected");

async function run<T>(request: Request<T>, forbidden?: undefined, write?: boolean): Promise<InterviewOutcome<T>>;
async function run<T>(request: Request<T>, forbidden: "notInvited", write?: boolean): Promise<StudentInterviewOutcome<T>>;
async function run<T>(request: Request<T>, forbidden?: "notInvited", write = false): Promise<StudentInterviewOutcome<T>> {
  try {
    const answer = await request();
    if (answer.ok) return { kind: "ok", value: answer.body };
    if (answer.status === 403 && forbidden !== undefined) return { kind: forbidden };
    if (write && refusedWrite(answer)) return { kind: "rejected" };
    switch (answer.status) {
      case 401: return { kind: "signedOut" };
      case 404: return { kind: "notFound" };
      case 409: return { kind: "conflict" };
      case 400: case 413: case 415: case 422: return { kind: "rejected" };
      default: return { kind: "unavailable" };
    }
  } catch {
    return { kind: "unavailable" };
  }
}

const none = { query: undefined } as const;

export const readInterview = (documentId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview.get", { params: { documentId }, ...none, body: undefined }));

export const addInterviewQuestion = (documentId: string, input: { paragraphRef: string | null; questionText: string }, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-questions.post", { params: { documentId }, ...none, body: input }), undefined, true);

export const removeInterviewQuestion = (documentId: string, questionId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-questions.delete", { params: { documentId, questionId }, ...none, body: undefined }), undefined, true);

/** OC-55: closes a question after the invitation, once; 409 before the invitation or for a question already closed. */
export type InterviewClosing = Input<"work.interview-question-close.post">["body"];
export const closeInterviewQuestion = (documentId: string, questionId: string, body: InterviewClosing, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-question-close.post", { params: { documentId, questionId }, ...none, body }), undefined, true);

export const inviteToInterview = (documentId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-invite.post", { params: { documentId }, ...none, body: undefined }), undefined, true);

export const setInterviewAppointment = (documentId: string, body: InterviewAppointmentInput, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-appointment.put", { params: { documentId }, ...none, body }), undefined, true);

export const markInterviewHeld = (documentId: string, date: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-held.post", { params: { documentId }, ...none, body: { date } }), undefined, true);

export const readInterviewPdf = (documentId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-pdf.get", { params: { documentId }, ...none, body: undefined }));

// The student's side (PIL-K-RAZGOVOR): the same read, owner_or_course_teacher, where 403 means not yet invited.
export const readInterviewAsStudent = (documentId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview.get", { params: { documentId }, ...none, body: undefined }), "notInvited");

/** One explanation, up to 2000 characters; the answer is the explanation as the server stored it. Sent again after a lost answer it repeats the same `requestKey`, so it is never written twice.
 * A refusal of such a repeated attempt says nothing about the first one, so it reads as unknown (`unavailable`); only the ended session is told as it is. */
export const sendInterviewExplanation = (documentId: string, input: { questionId: string | null; text: string }, options?: ApiOptions) =>
  run(async () => {
    const answer = await answerWithKey(`work.interview-explanations.post:${documentId}`, input, (requestKey) =>
      createApi(options)("work.interview-explanations.post", { params: { documentId }, ...none, body: { ...input, requestKey } }));
    return !answer.ok && answer.unconfirmed && answer.status !== 401 ? { ok: false, status: 0, code: "unconfirmed" } : answer;
  }, "notInvited", true);

// PIL-K-RAZGOVOR-PRILOG (SRV #644): the owning student's note to the preparation, after the invitation.
export type InterviewNoteInput = Input<"work.interview-notes.post">["body"];
/** The contract's limit of one note in bytes (work.interview-notes.post, byteSize maximum). */
export const INTERVIEW_NOTE_MAX_BYTES = 1_048_576;

/** One note, a UTF-8 text or a PDF in Base64; 403 before the invitation, 409 once the interview is held. */
export const attachInterviewNote = (documentId: string, body: InterviewNoteInput, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-notes.post", { params: { documentId }, ...none, body }), "notInvited", true);

/**
 * PROC-RAZGOVOR-SRV: the assistant's suggestion of questions for the conversation. Nothing is stored by the server;
 * what the teacher keeps is saved with `addInterviewQuestion`. 409 is a submission that is not live or a spent limit.
 */
export const suggestInterviewQuestions = (documentId: string, options?: ApiOptions) =>
  run(() => createApi(options)("work.interview-question-suggestions.post", { params: { documentId }, ...none, body: undefined }));
