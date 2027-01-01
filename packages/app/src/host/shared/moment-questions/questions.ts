// R-14: the same questions, in the same order, for the teacher and for the student, made only of what the summary and its
// details state. A gap of the record is left out: it can be a fault of the system and is not the student's to answer for.
import { momentQuestionsHr as t } from "./messages.hr";

export type MomentQuestion = { readonly at: string; readonly text: string };

export const MOMENT_QUESTIONS = 5;

/** A place of the record as the page reads it; only pastes, imports and transfers are asked about. */
export type RecordMoment =
  | { readonly kind: "paste"; readonly at: string; readonly characters: number }
  | { readonly kind: "import" | "assistant" | "gap" | "note"; readonly at: string };
type Asked = Extract<RecordMoment, { kind: "paste" }> | (RecordMoment & { kind: "import" | "assistant" });

const format = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** The largest pastes, the first transfer from the assistant and the first import; at most five, oldest first. */
export function momentQuestionsOf(moments: readonly RecordMoment[]): readonly MomentQuestion[] {
  const all = moments.filter((m): m is Asked => m.kind === "paste" || m.kind === "import" || m.kind === "assistant");
  const pastes = all.flatMap((m) => (m.kind === "paste" ? [m] : [])).sort((a, b) => b.characters - a.characters);
  const wanted = [pastes[0], all.find((m) => m.kind === "assistant"), all.find((m) => m.kind === "import"), ...pastes.slice(1)];
  return wanted.filter((m): m is Asked => m !== undefined).slice(0, MOMENT_QUESTIONS)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map((m) => {
      const when = format.format(new Date(m.at));
      return { at: m.at, text: m.kind === "paste" ? t.paste(when, m.characters) : m.kind === "assistant" ? t.assistant(when) : t.imported(when) };
    });
}
