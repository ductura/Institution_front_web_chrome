/**
 * The words of the "Riječi" tab, each a whole one (decision of 22 December 2026): "odluku", where the change itself put in a
 * single "u". Read from the paragraphs' texts around each change; the record and the count of its changes stay as they are.
 */
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";

import type { WordItem, WordKind, WordRows } from "./panel-model";
import { pasted } from "./video";
import { placeOf, wordSpan, type ChangedParagraph } from "./whole-word";

type Change = Pick<ReplayPlayerChange, "index" | "source" | "studio">;
/**
 * Neighbouring keys of one kind in one paragraph, read as one edit. `text` is the paragraph the edit is seen in: after it for
 * what came in, before it for what went out. `owners` says for each of its own characters which change it is of.
 */
type Run = { blockId: string; kind: WordKind; before: string; after: string; start: number; owners: number[] };

type Found = { text: string; first: number; last: number; partial: boolean };

/** The words an edit put in or took out, where the first of them begins, and what is left of a word it cut. */
function wordsIn(run: Run): { words: Found[]; from: number; was: string; left: string } {
  const removal = run.kind === "delete";
  const units = run.owners.length;
  const was = [...run.before];
  const now = [...run.after];
  const chars = removal ? was : now;
  const holder = removal ? run.before : run.after;
  const start = [...holder.slice(0, run.start)].length;
  const size = [...holder.slice(run.start, run.start + units)].length;
  const { at, from, wasTo, nowTo } = wordSpan(was, now, start, removal ? size : 0, removal ? 0 : size);
  const to = removal ? wasTo : nowTo;
  // `owners` counts units of the string, the span whole characters.
  const own: number[] = [];
  let unit = 0;
  for (const char of chars.slice(start, start + size)) { own.push(run.owners[unit]!); unit += char.length; }
  // A repeated letter may have moved the edit to the left: its characters are then the same ones, turned round.
  const ownerAt = (i: number): number | undefined => (i < at || i >= at + size ? undefined : own[(((i - start) % size) + size) % size]);
  const words: Found[] = [];
  let word: Found | null = null;
  for (let i = from; i <= to; i++) {
    if (i === to || /\s/.test(chars[i]!)) {
      if (word !== null && word.last > 0) words.push(word);
      word = null;
      continue;
    }
    word ??= { text: "", first: Number.POSITIVE_INFINITY, last: 0, partial: false };
    word.text += chars[i]!;
    const owner = ownerAt(i);
    if (owner === undefined) word.partial = true;
    else { word.first = Math.min(word.first, owner); word.last = Math.max(word.last, owner); }
  }
  return { words, from, was: was.slice(from, wasTo).join(""), left: now.slice(from, nowTo).join("") };
}
/**
 * The words of the changes `first` to `last`, a row for each stretch of one paragraph. A word that only grew on ("odluk", later
 * "odluku") is shown again where it grew and marked `again`, so it is counted once, as the one word it is.
 */
export function sessionWords(session: number | null, first: number, last: number, changes: readonly Change[], paragraphs: ReadonlyMap<number, readonly ChangedParagraph[]>): WordRows {
  const rows: WordItem[][] = [];
  let row: WordItem[] | null = null;
  let block: string | null = null;
  let run: Run | null = null;
  /** What was left of a word that was cut and counted as taken out: the word written on from it is a new one. */
  const cut = new Map<string, { from: number; left: string }>();
  let total = 0;
  let count = 0;

  const close = () => {
    if (run === null) return;
    const { words, from, was, left } = wordsIn(run);
    const before = cut.get(run.blockId);
    cut.delete(run.blockId);
    if (words.length > 0) {
      if (row === null || block !== run.blockId) { row = []; rows.push(row); }
      block = run.blockId;
      for (const word of words) {
        const again = run.kind !== "delete" && word.partial && !(before !== undefined && before.from === from && before.left === was);
        row.push({ text: word.text, kind: run.kind, first: word.first, last: word.last, ...(again ? { again: true as const } : {}) });
        total++;
        if (!again) count++;
      }
      if (run.kind === "delete" && left !== "") cut.set(run.blockId, { from, left });
    }
    run = null;
  };

  for (let index = first; index <= last; index++) {
    const change = changes[index - 1];
    const touched = paragraphs.get(index);
    if (change === undefined || touched === undefined) continue;
    const put: WordKind = change.studio ? "studio" : pasted(change.source) ? "paste" : "text";
    // What a change took out stands before what it put in, over all its paragraphs.
    for (const { blockId, before, after } of touched) {
      const { start, removed, inserted } = placeOf({ before, after });
      if (removed === 0) continue;
      const between = before.slice(0, start) + before.slice(start + removed);
      const owners = new Array<number>(removed).fill(index);
      if (inserted === 0 && run?.kind === "delete" && run.blockId === blockId && run.after === before && start <= run.start && run.start <= start + removed) {
        const earlier: Run = run;
        const left: number = earlier.start - start;
        run = { ...earlier, after: between, start, owners: [...owners.slice(0, left), ...earlier.owners, ...owners.slice(left)] };
      } else {
        close();
        run = { blockId, kind: "delete", before, after: between, start, owners };
      }
    }
    for (const { blockId, before, after } of touched) {
      const { start, removed, inserted } = placeOf({ before, after });
      if (inserted === 0) continue;
      const between = removed === 0 ? before : before.slice(0, start) + before.slice(start + removed);
      const owners = new Array<number>(inserted).fill(index);
      if (put === "text" && removed === 0 && run?.kind === "text" && run.blockId === blockId && run.after === before && start >= run.start && start <= run.start + run.owners.length) {
        run.owners.splice(start - run.start, 0, ...owners);
        run.after = after;
      } else {
        close();
        run = { blockId, kind: put, before: between, after, start, owners };
      }
    }
  }
  close();
  return { session, rows, total, count };
}
