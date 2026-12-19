// Rules of the question suggestions (PROC-RAZGOVOR-WEB), apart from React so they are tested directly.
import type { InterviewSuggestMessages } from "./suggest-messages";
import type { InterviewOutcome } from "./port";

/** The server's limit of one suggested question; a kept question is held to the same limit. */
export const SUGGESTION_MAX_CHARS = 2000;

export type Draft = { readonly id: number; readonly text: string };

/** Numbered drafts from the answer; blank entries are dropped. */
export const draftsOf = (questions: readonly string[]): Draft[] =>
  questions.filter((q) => q.trim() !== "").map((text, id) => ({ id, text }));

/** What blocks a draft from being saved, as the text to show; null when it can be saved. */
export function draftError(text: string, m: Pick<InterviewSuggestMessages, "empty" | "tooLong">): string | null {
  const trimmed = text.trim();
  if (trimmed === "") return m.empty;
  return [...trimmed].length > SUGGESTION_MAX_CHARS ? m.tooLong : null;
}

/** null for 401: the shell leads to the AAI@EduHr sign-in and the page says nothing. */
export function suggestFailure(outcome: Exclude<InterviewOutcome<unknown>, { kind: "ok" }>, m: Pick<InterviewSuggestMessages, "conflict" | "rejected" | "notFound" | "failed">): string | null {
  switch (outcome.kind) {
    case "signedOut": return null;
    case "notFound": return m.notFound;
    case "conflict": return m.conflict;
    case "rejected": return m.rejected;
    default: return m.failed;
  }
}
