// The text of this writer that a change took off the sheet without it reaching the work (IP-4): others' changes under
// their unconfirmed ones, or one of those taken back. Read off that change alone, letter by letter: a step may stay
// while its text goes (this writer's own deletion, moved, now covers it too), and a step may go while its text stays (a
// moved paragraph that is back in its place).
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AttrStep, DocAttrStep, ReplaceStep, type Step } from "@tiptap/pm/transform";

import { foreignPart } from "./foreign-change";

/** `step`: whose text it is, as the index of the unconfirmed step; `from` and `to`: its place on the sheet before. */
export type Gone = { readonly step: number; readonly from: number; readonly to: number; readonly text: string; readonly value: boolean };

/** A part of what a step put in: `offset` letters into it. */
type Piece = { readonly from: number; readonly to: number; readonly offset: number };
/** A part that a moved block took along: `rel` letters into what `into` put in. */
type Carried = { readonly step: number; readonly into: number; readonly rel: number; readonly size: number; readonly offset: number };

/** The words an atom or an attribute holds: a footnote, the cells of a table, a caption, a formula. */
export function wordsIn(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(wordsIn).filter(Boolean).join("\n");
  return "";
}
const WORDS = ["title", "text", "rows", "caption", "tex", "source"];
export const atomWords = (node: { readonly attrs: Readonly<Record<string, unknown>> }) => WORDS.map((name) => wordsIn(node.attrs[name])).filter(Boolean).join("\n");

type Range = { readonly start: number; readonly end: number; readonly grew: number };
// Asked for each of the waiting steps by each one before it.
const known = new WeakMap<Step, readonly Range[]>();
function rangesOf(step: Step): readonly Range[] {
  let ranges = known.get(step);
  if (!ranges) {
    const made: Range[] = [];
    step.getMap().forEach((start, end, newStart, newEnd) => { made.push({ start, end, grew: newEnd - newStart - (end - start) }); });
    known.set(step, (ranges = made));
  }
  return ranges;
}

/**
 * What is left of `pieces` after a later step, on the document it made. Counted from the ranges themselves: with two
 * ranges at one place (a block's kind changed around nothing), `StepMap.map` moves a place over the first one only.
 */
function after(pieces: readonly Piece[], step: Step): readonly Piece[] {
  const ranges = rangesOf(step);
  const first = ranges[0]?.start ?? Infinity;
  if (pieces.every(({ to }) => to <= first)) return pieces;
  return pieces.flatMap(({ from, to, offset }) => {
    const out: Piece[] = [];
    let start = from;
    let moved = 0;
    const add = (stop: number) => { if (start < stop) out.push({ from: start + moved, to: stop + moved, offset: offset + start - from }); };
    for (const range of ranges) {
      if (range.start >= to) break;
      add(range.start);
      start = Math.max(start, range.end);
      moved += range.grew;
    }
    add(to);
    return out;
  });
}

/** What the step itself puts on the sheet. An attribute stands where its block does. */
function putIn(step: Step): Piece[] {
  if (step instanceof AttrStep) return step.attr === "nodeId" ? [] : [{ from: step.pos, to: step.pos + 1, offset: 0 }];
  const out: Piece[] = [];
  let offset = 0;
  step.getMap().forEach((_from, _to, from, to) => {
    if (from < to) out.push({ from, to, offset });
    offset += to - from;
  });
  return out;
}

const removes = (step: Step): step is ReplaceStep => step instanceof ReplaceStep && step.from < step.to;
const removed = (doc: PmNode, step: ReplaceStep) => doc.slice(step.from, step.to);

/**
 * `origins`: the change each unconfirmed step was made in, as before `tr`. A block moved by one change (taken out and
 * put in again) brings no text of its own: its letters belong to the steps that typed them, wherever it stands.
 */
export function goneText(tr: Transaction, steps: readonly Step[], origins: readonly unknown[]): Gone[] {
  const part = foreignPart(tr)!;
  const now = new Map(part.own.map((old, i) => [old, part.to + i]));
  const docAt = (index: number) => tr.docs[index] ?? tr.doc;
  // The change takes the unconfirmed steps back first, the last one first.
  const docBefore = (i: number) => docAt(part.from - i);
  const swallowed = steps.some((step, i) => {
    const at = now.get(i);
    if (at === undefined || !removes(step)) return false;
    const next = tr.steps[at]!;
    return removes(next) && !removed(docBefore(i), step).eq(removed(docAt(at), next));
  });
  if (!swallowed && part.own.length === steps.length) return [];

  /** Taken out by the key, put in by the value. Not when only the taking out is left: then the block is gone. */
  const moves = new Map<number, number>();
  steps.forEach((step, i) => {
    if (!(step instanceof ReplaceStep) || step.slice.size === 0) return;
    for (let out = i - 1; out >= 0 && origins[out] === origins[i]; out--) {
      const taking = steps[out]!;
      if (moves.has(out) || !removes(taking) || !step.slice.eq(removed(docBefore(out), taking))) continue;
      if (!now.has(out) || now.has(i)) moves.set(out, i);
      return;
    }
  });
  const movedIn = new Set(moves.values());

  const gone: Gone[] = [];
  steps.forEach((step, i) => {
    if (movedIn.has(i) || (now.has(i) && !swallowed)) return;
    const carried: Carried[] = [];
    let before: readonly Piece[] = putIn(step);
    for (let next = i + 1; next < steps.length && (before.length > 0 || carried.some(({ into }) => into >= next)); next++) {
      const later = steps[next]!;
      // A later value of the same attribute holds what the writer left of this one.
      if (step instanceof AttrStep && later instanceof AttrStep && later.attr === step.attr) before = before.filter(({ from }) => from !== later.pos);
      const into = moves.get(next);
      if (into !== undefined && removes(later)) {
        for (const { from, to, offset } of before) {
          const [start, stop] = [Math.max(from, later.from), Math.min(to, later.to)];
          if (start < stop) carried.push({ step: i, into, rel: start - later.from, size: stop - start, offset: offset + start - from });
        }
      }
      before = after(before, later);
      for (const { into: at, rel, size, offset } of carried) if (at === next) before = [...before, ...landed(later, rel, size, offset)];
    }
    if (step instanceof DocAttrStep) {
      if (!now.has(i)) gone.push({ step: i, from: 0, to: 0, text: wordsIn(step.value), value: true });
      return;
    }
    const stays: Piece[] = [];
    const follow = (pieces: readonly Piece[], at: number) => {
      for (let next = at + 1; next < tr.steps.length && pieces.length > 0; next++) pieces = after(pieces, tr.steps[next]!);
      stays.push(...pieces);
    };
    if (now.has(i)) follow(putIn(tr.steps[now.get(i)!]!), now.get(i)!);
    for (const { into, rel, size, offset } of carried) if (now.has(into)) follow(landed(tr.steps[now.get(into)!]!, rel, size, offset), now.get(into)!);
    stays.sort((a, b) => a.offset - b.offset);
    for (const piece of before) {
      let from = piece.from;
      const tell = (to: number) => {
        if (from < to) gone.push({ step: i, from, to, value: step instanceof AttrStep, text: step instanceof AttrStep ? wordsIn(step.value) : tr.before.textBetween(from, to, "\n", atomWords) });
      };
      for (const stay of stays) {
        const start = piece.from + stay.offset - piece.offset;
        const stop = start + stay.to - stay.from;
        if (stop <= from || start >= piece.to) continue;
        tell(start);
        from = Math.max(from, stop);
      }
      tell(piece.to);
    }
  });
  // What was put in is read off the sheet, with every value it got since: a value inside it is not told again.
  const put = gone.filter(({ value }) => !value);
  return gone
    .filter(({ from, to, value }) => !value || from === to || !put.some((range) => range.from <= from && to <= range.to))
    .sort((a, b) => a.from - b.from);
}

/** The carried part where `into` puts it. */
function landed(into: Step, rel: number, size: number, offset: number): Piece[] {
  const [whole] = putIn(into);
  return whole ? [{ from: whole.from + rel, to: whole.from + rel + size, offset }] : [];
}
