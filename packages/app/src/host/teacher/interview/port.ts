// The teacher's port of the interview preparation (WEB-1530). The page talks only to this port;
// the real one answers through src/client, the fake one through memory.
import type { InterviewAppointmentInput, InterviewClosing, InterviewOutcome, InterviewPreparation, InterviewQuestion, InterviewSuggestions } from "../../../../../../src/client/work-interview";
import {
  addInterviewQuestion, closeInterviewQuestion, inviteToInterview, markInterviewHeld, readInterview, readInterviewPdf, removeInterviewQuestion, setInterviewAppointment, suggestInterviewQuestions,
} from "../../../../../../src/client/work-interview";

export type { InterviewAppointmentInput, InterviewClosing, InterviewOutcome, InterviewPreparation, InterviewQuestion, InterviewSuggestions };
export type InterviewPdfFile = { readonly filename: string; readonly pdfBase64: string };

export interface InterviewTeacherPort {
  read(documentId: string): Promise<InterviewOutcome<InterviewPreparation>>;
  addQuestion(documentId: string, input: { paragraphRef: string | null; questionText: string }): Promise<InterviewOutcome<unknown>>;
  removeQuestion(documentId: string, questionId: string): Promise<InterviewOutcome<unknown>>;
  /** OC-55: closes a question after the invitation, once and with a reason. */
  closeQuestion(documentId: string, questionId: string, input: InterviewClosing): Promise<InterviewOutcome<unknown>>;
  invite(documentId: string): Promise<InterviewOutcome<InterviewPreparation>>;
  setAppointment(documentId: string, input: InterviewAppointmentInput): Promise<InterviewOutcome<InterviewPreparation>>;
  markHeld(documentId: string, date: string): Promise<InterviewOutcome<InterviewPreparation>>;
  pdf(documentId: string): Promise<InterviewOutcome<InterviewPdfFile>>;
  /** The assistant's suggestion; the server stores nothing (PROC-RAZGOVOR-SRV). */
  suggest(documentId: string): Promise<InterviewOutcome<InterviewSuggestions>>;
}

export const interviewPort: InterviewTeacherPort = {
  read: (id) => readInterview(id),
  addQuestion: (id, input) => addInterviewQuestion(id, input),
  removeQuestion: (id, questionId) => removeInterviewQuestion(id, questionId),
  closeQuestion: (id, questionId, input) => closeInterviewQuestion(id, questionId, input),
  invite: (id) => inviteToInterview(id),
  setAppointment: (id, input) => setInterviewAppointment(id, input),
  markHeld: (id, date) => markInterviewHeld(id, date),
  pdf: (id) => readInterviewPdf(id),
  suggest: (id) => suggestInterviewQuestions(id),
};
