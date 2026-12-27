/**
 * The mark of a change always covers whole words (decision of 22 December 2026): a letter put into "odluk." is shown as the
 * word it made, on the paper and in the list. Presentation only: the record, its counts and the order of its changes stay as
 * they are. The caret stands after the mark, as it always has.
 */
import { editText } from "@/client/replay-record/replay-footnotes";
import { editOf, type ParagraphEdit } from "@/components/replay/replay-view";

import type { ChangeGroup } from "./panel-model";
import type { Histories } from "./video";

const LETTER = /[\p{L}\p{M}\p{N}]/u;
const HIGH = /[\uD800-\uDBFF]/;
const LOW = /[\uDC00-\uDFFF]/;
const HYPHEN = /[-‐‑]/;
const letter = (chars: readonly string[], i: number): boolean => chars[i] !== undefined && LETTER.test(chars[i]!);
const hyphen = (chars: readonly string[], i: number): boolean => chars[i] !== undefined && HYPHEN.test(chars[i]!);

/** Whether the place between the characters `i - 1` and `i` is inside a word. A hyphen with a letter on both sides is part of it. */
function inside(chars: readonly string[], i: number): boolean {
  if (letter(chars, i - 1)) return letter(chars, i) || (hyphen(chars, i) && letter(chars, i + 1));
  return hyphen(chars, i - 1) && letter(chars, i - 2) && letter(chars, i);
}

/**
 * The stretch of whole words an edit went into, in characters: it took `removed` of them out of `was` at `start` and put
 * `inserted` in, which made `now`. `at` is where the edit is read to stand, and `from` where its first word begins.
 */
export function wordSpan(was: readonly string[], now: readonly string[], start: number, removed: number, inserted: number): { at: number; from: number; wasTo: number; nowTo: number } {
  let at = start;
  // A repeated letter leaves the place of an addition free ("d" + "obra d" + "ruga"): the one between two words is taken.
  const alone = removed === 0 ? { chars: now, other: was, size: inserted } : inserted === 0 ? { chars: was, other: now, size: removed } : null;
  if (alone !== null) {
    const { chars, other, size } = alone;
    for (let i = start; ; i--) {
      if (!inside(chars, i) && !inside(chars, i + size) && !inside(other, i)) { at = i; break; }
      if (i === 0 || chars[i - 1] !== chars[i - 1 + size]) break;
    }
  }
  let from = at;
  let wasTo = at + removed;
  let nowTo = at + inserted;
  while (inside(was, from) || inside(now, from)) from--;
  while (inside(was, wasTo) || inside(now, nowTo)) { wasTo++; nowTo++; }
  return { at, from, wasTo, nowTo };
}

/** The edit of a paragraph widened to whole words. `after` is the text the edit is placed in. */
export function wholeWords(after: string, edit: ParagraphEdit): ParagraphEdit & { left: string } {
  const now = [...after];
  const removed = [...edit.removed];
  const inserted = [...edit.inserted];
  if (removed.length === 0 && inserted.length === 0) return { ...edit, left: "" };
  const was = [...now.slice(0, edit.start), ...removed, ...now.slice(edit.start + inserted.length)];
  const { from, wasTo, nowTo } = wordSpan(was, now, edit.start, removed.length, inserted.length);
  const kept = now.slice(from, nowTo).join("");
  return {
    start: from,
    removed: removed.length === 0 ? "" : was.slice(from, wasTo).join(""),
    inserted: inserted.length === 0 ? "" : kept,
    // What is left of the words a deletion went into; nothing when whole words were taken out.
    left: inserted.length === 0 ? kept : "",
  };
}

export type ChangedParagraph = { blockId: string; before: string; after: string };
export type GroupWords = { removed: string; inserted: string; left: string };

/** What each change did to the text of each paragraph and of each cell of a table, by the change's number. */
export function changedParagraphs(histories: Histories): Map<number, ChangedParagraph[]> {
  const out = new Map<number, ChangedParagraph[]>();
  for (const [blockId, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      // A cell of a table is read as a paragraph of its own.
      const rows = (e.cells ?? []).map(({ place, before, after }) => ({ blockId: `${blockId} ${place}`, before, after }));
      if (e.removed !== "" || e.inserted !== "") rows.unshift({ blockId, before: e.before ?? "", after: e.after ?? "" });
      const list = out.get(e.index);
      if (list !== undefined) list.push(...rows);
      else if (rows.length > 0) out.set(e.index, rows);
    }
  }
  return out;
}

type Run = { blockId: string; before: string; after: string; start: number; end: number };

/** Where one change of a paragraph begins, and how much it took out and put in, in the units of the string. */
export function placeOf({ before, after }: Pick<ChangedParagraph, "before" | "after">): { start: number; removed: number; inserted: number } {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  // Never between the two halves of one character.
  if (start > 0 && HIGH.test(before[start - 1]!)) start--;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (end > 0 && LOW.test(before[before.length - end]!)) end--;
  return { start, removed: before.length - start - end, inserted: after.length - start - end };
}

/**
 * The words of a list's entry up to change `last`: neighbouring keys are read as one edit, so a word typed or taken out letter
 * by letter is one word. Places apart from each other are kept apart by "…", paragraphs by a space.
 */
export function groupWords(group: Pick<ChangeGroup, "first" | "last" | "footnotes">, last: number, paragraphs: ReadonlyMap<number, readonly ChangedParagraph[]>): GroupWords {
  const runs: Run[] = [];
  for (let index = group.first; index <= Math.min(last, group.last); index++) {
    for (const row of paragraphs.get(index) ?? []) {
      const at = placeOf(row);
      const run = runs.findLast((r) => r.blockId === row.blockId);
      if (run !== undefined && run.after === row.before && at.start <= run.end && at.start + at.removed >= run.start) {
        run.after = row.after;
        run.end = Math.max(run.end - at.removed, at.start) + at.inserted;
        run.start = Math.min(run.start, at.start);
      } else runs.push({ blockId: row.blockId, before: row.before, after: row.after, start: at.start, end: at.start + at.inserted });
    }
  }
  const out: GroupWords = { removed: "", inserted: "", left: "" };
  let previous: string | null = null;
  for (const run of runs) {
    const edit = editOf(run.before, run.after, run.after);
    if (edit === null) continue;
    const words = wholeWords(run.after, edit);
    const between = previous === null ? "" : previous === run.blockId ? " … " : " ";
    for (const key of ["removed", "inserted", "left"] as const) {
      if (words[key] !== "") out[key] += (out[key] === "" ? "" : between) + words[key];
    }
    previous = run.blockId;
  }
  return { ...out, ...editText({ removed: out.removed, inserted: out.inserted, ...(group.footnotes && { footnotes: group.footnotes }) }, " ") };
}

/** The end of a text for a narrow line, as `lastChars`, but cut between two words. */
export function lastWords(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length > max ? `… ${chars.slice(-max).join("").replace(/^\S*\s+/, "")}` : chars.join("");
}
