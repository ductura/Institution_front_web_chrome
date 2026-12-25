// STUDIO-01 (functions 21 and 22) "Proba obrane": the student rehearses answering a question and a changed
// situation. Everything stays on this device; Ductura writes no answer, so the model only holds the student's words.
import { mentorCardHr } from "./messages.hr";

const t = mentorCardHr.defense.rehearsal;

/** What the student wrote for one question: the original answer and the "what if" block, kept apart. */
export type RehearsalEntry = { readonly answer: string; readonly assumption: string; readonly whatIf: string };
export type RehearsalStore = Readonly<Record<string, RehearsalEntry>>;

export const EMPTY_REHEARSAL: RehearsalStore = {};
export const EMPTY_ENTRY: RehearsalEntry = { answer: "", assumption: "", whatIf: "" };
/** Short answers, then the lengths faculties set for the talk (10, 15, 20 or 30 minutes; sources in the PR of R-15). */
export const REHEARSAL_MINUTES = [1, 2, 3, 10, 15, 20, 30] as const;

const MAX_QUESTIONS = 100;
/** The longest question key kept; the writing side refuses a longer one so that read and write agree. */
export const MAX_QUESTION = 5_000;
/** The longest answer, assumption or what-if kept; the fields stop at it and a longer stored text is no entry. */
export const MAX_TEXT = 5_000;

const text = (raw: unknown): string => (typeof raw === "string" ? raw : "");
const tooLong = (raw: unknown): boolean => typeof raw === "string" && raw.length > MAX_TEXT;

/** A saved store is an object of entries by question; anything else is no store and gives the empty one. */
export function parseRehearsal(raw: unknown): RehearsalStore {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return EMPTY_REHEARSAL;
  // No prototype: a saved question such as "__proto__" stays an ordinary entry.
  const out: Record<string, RehearsalEntry> = Object.create(null) as Record<string, RehearsalEntry>;
  for (const [question, value] of Object.entries(raw).slice(0, MAX_QUESTIONS)) {
    if (typeof value !== "object" || value === null) continue;
    // A key is never shortened: it must stay the one the answer was written under (a longer key is no entry).
    if (question.length > MAX_QUESTION) continue;
    const v = value as Record<string, unknown>;
    // Nothing is cut silently: an entry with a text over the limit is skipped, as the write side refuses it.
    if (tooLong(v.answer) || tooLong(v.assumption) || tooLong(v.whatIf)) continue;
    out[question] = { answer: text(v.answer), assumption: text(v.assumption), whatIf: text(v.whatIf) };
  }
  return out;
}

/** The questions to pick from, all derived from the work: its question, its hypotheses and its limits. */
export function rehearsalQuestions(question: string, hypotheses: readonly string[]): string[] {
  const asked = [
    ...(question.trim() === "" ? [] : [question.trim()]),
    ...hypotheses.map((h) => t.hypothesisQuestion.replace("{h}", h)),
    t.limitsQuestion,
  ];
  return [...new Set(asked)];
}

/** The derived questions first, then the saved ones that are not derived (the student's own), so they can be picked again. */
export function rehearsalOptions(derived: readonly string[], store: RehearsalStore): string[] {
  return [...new Set([...derived, ...Object.keys(store)])];
}

/** "mm:ss" for the seconds left. */
export const clock = (seconds: number): string =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
