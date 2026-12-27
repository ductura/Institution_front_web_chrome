// Narrowing down when a paragraph came to look as it does (R-42): the reader says of one state after another whether what they
// look for is already there, and each answer halves the changes left. Pure; it reads the record and judges nothing by itself.
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

type Change = Extract<ParagraphHistoryEntry, { entry: "change" }>;
/** `gap`: the record has a break between the change before and this one. */
export type ParagraphState = { readonly index: number; readonly before: string; readonly after: string; readonly gap: boolean };

/** Below this many states the list of changes shows as much as the questions would. */
export const LEAST_STATES = 4;

/** The states the paragraph went through up to change `at`, one per change that changed its text. */
export function statesOf(history: readonly ParagraphHistoryEntry[], at: number): readonly ParagraphState[] {
  const states: ParagraphState[] = [];
  let gap = false;
  for (const entry of history) {
    if (entry.entry === "gap") { gap ||= entry.beforeIndex <= at; continue; }
    const { index, before, after }: Change = entry;
    if (index > at) break;
    if ((before ?? "") === (after ?? "")) continue;
    states.push({ index, before: before ?? "", after: after ?? "", gap: gap && states.length > 0 });
    gap = false;
  }
  return states;
}

/** Two endpoints are comparable only inside an uninterrupted run of text states. */
export function follows(previous: ParagraphState | undefined, next: ParagraphState) {
  return previous !== undefined && !next.gap && previous.after === next.before;
}

export function canHunt(history: readonly ParagraphHistoryEntry[], total: number) {
  return statesOf(history, total).some((state, index, states) => follows(states[index - 1], state));
}

/** Reports refer to the whole record, including changes to other paragraphs. The earlier mark is already known. */
export function firstReport(reports: readonly number[], after: number, through: number): number | undefined {
  return reports.find(index => index > after && index <= through);
}

export type Narrowing =
  | { readonly done: false; readonly ask: number; readonly left: number }
  | { readonly done: true; readonly found: number };

/**
 * `answers`: whether the asked state already had it, in the order asked. The last state has it and the time before the first
 * has not, so the search always ends on one change. `left`: the most questions still to come, this one included.
 */
export function narrow(states: number, answers: readonly boolean[]): Narrowing {
  let without = -1, having = states - 1;
  for (const has of answers) {
    if (having - without <= 1) break;
    const middle = Math.floor((without + having) / 2);
    if (has) having = middle; else without = middle;
  }
  return having - without <= 1
    ? { done: true, found: having }
    : { done: false, ask: Math.floor((without + having) / 2), left: Math.ceil(Math.log2(having - without)) };
}
