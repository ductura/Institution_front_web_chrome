// ED-POB-11: a passage copied from a PDF arrives as plain text with a line end after every printed line, so the
// editor makes each line a paragraph. The paste is left as it is and recorded as it came; this offer joins the lines
// afterwards, on the student's click. No text is added but the spaces between the lines, none is taken but the hyphen
// of a divided word. Nothing here makes a network call.
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { asAppChange } from "@/components/editor/origin/origin-tracker";

/** Fewer lines than this are paragraphs a student pastes on purpose. */
const MIN_LINES = 3;
/** Printed lines are about as long as each other, and longer than the items of a list. */
const MIN_LENGTH = 30;
/** A line shorter than this part of the longest one, ending a sentence, ends its paragraph. */
const FULL = 0.8;

const SENTENCE_END = /[.!?…:]["”“»)\]]*$/u;
const ITEM = /^(?:[•●▪◦–—-]|\d{1,3}[.)]|[a-zčćđšž]\))\s/u;
const DIVIDED = /\p{L}[-\u00ad\u2010]$/u;

/** One line and how the next one follows it: a paragraph ends, a space comes between, or a divided word goes on. */
export type Line = { readonly text: string; readonly next: "end" | "space" | "word" };

/** The lines as the editor makes blocks of them (`parseFromClipboard`), with whether an empty line stood behind each. */
function split(pasted: string): { text: string; blank: boolean }[] {
  const lines: { text: string; blank: boolean }[] = [];
  let at = 0;
  for (const found of pasted.matchAll(/(?:\r\n?|\n)+/gu)) {
    lines.push({ text: pasted.slice(at, found.index), blank: found[0].replace(/\r\n?/gu, "\n").length > 1 });
    at = found.index + found[0].length;
  }
  lines.push({ text: pasted.slice(at), blank: true });
  return lines;
}

/** The lines of a passage whose paragraphs were cut at the printed line, or null when the text is not one. */
export function brokenLines(pasted: string): Line[] | null {
  const raw = split(pasted);
  const texts = raw.map(({ text }) => text.trim());
  let filled = 0;
  let long = 0;
  let longest = 0;
  for (const text of texts) {
    if (!text) continue;
    filled++;
    if (text.length >= MIN_LENGTH) long++;
    longest = Math.max(longest, text.length);
  }
  // The upper median reaches MIN_LENGTH when at least half the nonempty lines do.
  if (filled < MIN_LINES || long * 2 < filled) return null;
  const lines = raw.map(({ text, blank }, index): Line => {
    const own = texts[index]!;
    const after = texts[index + 1];
    const number = /^\d+$/u;
    if (!own || !after || blank || ITEM.test(after) || number.test(own) || number.test(after)) return { text, next: "end" };
    if (DIVIDED.test(own) && /^\p{Ll}/u.test(after)) return { text, next: "word" };
    return { text, next: SENTENCE_END.test(own) && own.length < longest * FULL ? "end" : "space" };
  });
  // Broken in the middle of a sentence at least as often as not: verses, lists and real paragraphs are not asked about.
  const cut = lines.filter(({ next }, index) => next === "word" || (next === "space" && !SENTENCE_END.test(texts[index]!)));
  return cut.length * 2 >= filled - 1 ? lines : null;
}

/** The change that joins the lines pasted between `from` and `to`, or null when the blocks there are not those lines. */
export function joinLines(state: EditorState, from: number, to: number, lines: readonly Line[]): Transaction | null {
  if (from < 0 || to <= from || to > state.doc.content.size) return null;
  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (!$from.parent.isTextblock || !$to.parent.isTextblock || $from.depth !== $to.depth || $from.node(-1) !== $to.node(-1)) return null;
  const holder = $from.node(-1);
  const blocks: { start: number; end: number; node: PmNode }[] = [];
  const pos = $from.start(-1);
  holder.forEach((node, offset) => {
    if (pos + offset >= $from.before() && pos + offset <= $to.before()) {
      blocks.push({ node, start: pos + offset + 1, end: pos + offset + 1 + node.content.size });
    }
  });
  if (blocks.length !== lines.length) return null;
  const same = blocks.every(({ start, end }, index) =>
    state.doc.textBetween(Math.max(start, from), Math.min(end, to), "", "\ufffc") === lines[index]!.text);
  if (!same) return null;
  const tr = state.tr;
  // From the end, so the positions in front still hold.
  for (let index = lines.length - 2; index >= 0; index--) {
    const { text, next } = lines[index]!;
    if (next === "end") continue;
    const { end } = blocks[index]!;
    const behind = blocks[index + 1]!;
    const tail = text.length - text.trimEnd().length + (next === "word" ? 1 : 0);
    const lead = lines[index + 1]!.text.length - lines[index + 1]!.text.trimStart().length;
    tr.delete(end - tail, behind.start + lead);
    if (next === "space") tr.insertText(" ", end - tail);
  }
  if (!tr.docChanged) return null;
  return asAppChange(tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(to))));
}
