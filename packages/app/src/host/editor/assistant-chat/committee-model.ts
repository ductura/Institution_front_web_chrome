// V19 (R7): practising the defence before an imagined committee. Three members, each with the questions such a member asks;
// a question that belongs to a chapter leads there. Practice only: nothing is answered, saved, counted or graded.
import { committeeHr as t } from "./committee.messages.hr";

export type MemberId = "method" | "topic" | "reviewer";
export const MEMBERS: readonly MemberId[] = ["method", "topic", "reviewer"];

export type CommitteeQuestion = {
  readonly text: string;
  /** The chapter the question is about, when the work has one. */
  readonly chapter: { readonly pos: number; readonly text: string } | null;
};

/** The words a chapter's name has when a question belongs to it; a question without them is about the whole work. */
const CHAPTERS: Record<MemberId, readonly (RegExp | null)[]> = {
  method: [/uvod/, /metod|uzorak/, /metod|uzorak|slucaj/, /rezultat|nalaz|analiz/, /ogranicenj|rasprav/],
  topic: [/teorij|pojm|pregled/, /teorij|pojm|pregled/, /rasprav|rezultat|nalaz/, /zakljuc/, null],
  reviewer: [/uvod/, /zakljuc/, /rezultat|nalaz|analiz/, /literatur|izvor/, null],
};

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/gu, "").replace(/đ/gu, "d");

export function questionsOf(member: MemberId, headings: readonly { readonly pos: number; readonly text: string }[]): CommitteeQuestion[] {
  return t.members[member].questions.map((text, i) => {
    const words = CHAPTERS[member][i] ?? null;
    return { text, chapter: words === null ? null : headings.find((h) => words.test(plain(h.text))) ?? null };
  });
}
