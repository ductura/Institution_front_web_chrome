// PRIKAZ-RADA-WEB: pure rules of the facts column beside the work (as the teacher view on the public page).
// Only what the server states: sessions per day, the largest listed paste (above the faculty's threshold, never
// called the largest of all), the period of the record and the word count of the text on screen. No share and no
// sum of pastes here. No network call here.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { countTextWords } from "../../../../../../src/lib/i18n/length-line";
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";

export type DayBar = { readonly day: string; readonly minutes: number; readonly level: number };

/** Minutes of the sessions summed per Zagreb day, oldest first, the last `max` days; level 1..10 of the longest day. */
export function dayBars(items: ProcessSummaryV1["sessions"]["items"], max = 7): readonly DayBar[] {
  const days = new Map<string, { label: string; minutes: number }>();
  for (const s of items) {
    const from = zagrebEpochMs(s.from), to = zagrebEpochMs(s.to);
    if (from === null || to === null || to < from) continue;
    const w = zagrebWall(from);
    const key = `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
    const day = days.get(key) ?? { label: `${w.day}. ${w.month}.`, minutes: 0 };
    day.minutes += Math.max(1, Math.round((to - from) / 60_000));
    days.set(key, day);
  }
  const shown = [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-max);
  const top = Math.max(1, ...shown.map(([, d]) => d.minutes));
  return shown.map(([, d]) => ({ day: d.label, minutes: d.minutes, level: Math.max(1, Math.round((d.minutes / top) * 10)) }));
}

/** The largest listed paste in characters; null when none is listed (every paste was under the threshold or none). */
export function largestListed(pastes: ProcessSummaryV1["pastes"]): number | null {
  return pastes.listed.length === 0 ? null : Math.max(...pastes.listed.map((p) => p.characters));
}

const WORD = /\p{L}[\p{L}\p{N}'’-]*|\p{N}+/gu;

/** Words of the text blocks on screen (letters or digits in a run), the same rule as "Usporedba verzija". */
export const wordsOf = (texts: readonly string[]): number =>
  texts.reduce((n, s) => n + (s.match(WORD) ?? []).length, 0);

/** Match the student's whitespace count in the status bar. Version rows retain
 * the comparison's tokenization and omit headings, even for the latest version. */
export function manuscriptCounts(blocks: readonly { readonly text: string; readonly heading: boolean }[]) {
  let words = 0;
  let paragraphWords = 0;
  for (const block of blocks) {
    words += countTextWords(block.text);
    if (!block.heading) paragraphWords += wordsOf([block.text]);
  }
  return { words, paragraphWords };
}
