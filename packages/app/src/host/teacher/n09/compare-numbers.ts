import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { characters, editOf } from "@/components/replay/replay-view";

import type { Highlight } from "../../shared/work-paper/comparison";

const NONE = 0;
/** One entry a UTF-16 unit, so the numbers line up with the ranges of a highlight. */
const units = (text: string, of: readonly number[]): number[] => {
  const out: number[] = [];
  let i = 0;
  for (const ch of text) { for (let k = 0; k < ch.length; k++) out.push(of[i] ?? NONE); i++; }
  return out;
};

/**
 * Which change between step `from` and step `to` put in each character that stands at `to`, and which one took out each
 * character that stood at `from`. Null when the paragraph's own history does not lead from one text to the other
 * (a gap of the record in between): then no number is shown rather than a guessed one.
 */
export function changesBetween(history: readonly ParagraphHistoryEntry[], from: number, to: number, before: string, after: string):
{ removedBy: number[]; insertedBy: number[] } | null {
  if (from >= to) return null;
  let text = before;
  // For every character now: the change that wrote it, or minus the place (from 1) it had in the text at `from`.
  let now = Array.from({ length: characters(before) }, (_, i) => -(i + 1));
  const removedBy = Array<number>(now.length).fill(NONE);
  for (const e of history) {
    if (e.entry === "gap") { if (e.beforeIndex > from && e.beforeIndex <= to) return null; continue; }
    if (e.index <= from || e.index > to) continue;
    if ((e.before ?? "") !== text) return null;
    const next = e.after ?? "";
    const edit = editOf(text, next, next);
    if (edit !== null) {
      const gone = characters(edit.removed);
      for (const mark of now.slice(edit.start, edit.start + gone)) if (mark < 0) removedBy[-mark - 1] = e.index;
      now = now.slice(0, edit.start).concat(Array<number>(characters(edit.inserted)).fill(e.index), now.slice(edit.start + gone));
    }
    text = next;
  }
  if (text !== after) return null;
  return { removedBy: units(before, removedBy), insertedBy: units(after, now.map((mark) => Math.max(NONE, mark))) };
}

/** Cuts the marked ranges where the change behind them differs; each piece gets the number the list shows for it and its kind. */
export function numberHighlights(marks: readonly Highlight[], by: readonly number[], shownAs: (change: number) => number, toneOf?: (change: number) => string | undefined): Highlight[] {
  return marks.flatMap((mark) => {
    const out: Highlight[] = [];
    for (let i = mark.from; i < mark.to; i++) {
      const written = by[i] ?? NONE;
      const last = out[out.length - 1];
      // White space or a kept letter inside a rewritten word belongs to the piece it is in.
      const change = written === NONE ? last?.change : shownAs(written);
      if (last !== undefined && last.change === change) last.to = i + 1;
      else {
        const tone = change === undefined ? undefined : toneOf?.(change);
        out.push({ from: i, to: i + 1, kind: mark.kind, ...(change === undefined ? {} : { change }), ...(tone === undefined ? {} : { tone }) });
      }
    }
    return out;
  });
}
