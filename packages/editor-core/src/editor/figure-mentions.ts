import type { Node as PmNode } from "@tiptap/pm/model";

import { numberedHeadings } from "./chapter-numbers";
import { crossReferenceTargets } from "./cross-references";
import { NODE_ID_ATTRIBUTE } from "./interop";

/** ED-POB-128: one place in the text that points to a table or a picture. `chapter` is the heading above it. */
/** `aside` (ED-POB-175): the mention only points from within parentheses, as in "(vidi tablicu 1)". */
export type FigureMention = { from: number; to: number; aside: boolean; chapter: { number: string; title: string } | null };

const WORDS = {
  table: "tablic(?:a|e|i|u|om|ama)|tabel(?:a|e|i|u|om|ama)|tabl?\\.|tables?",
  image: "slik(?:a|e|i|u|om|ama)|slici|sl\\.|figures?|fig\\.",
} as const;
// "A1" is the first table or picture of appendix A.
const NUMBER = "(?:[A-Z]{1,2})?\\d+(?:\\.\\d+)*";
/** "slika 1", "slika 1a", "tablice 1, 2 i 4", "tablica 2. i 1.", "slike 1–3"; a bare comma is not a list ("u tablici 1, 5 gradova"). */
const typed = (words: string) => new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${words})\\s*(?:broj\\s+|br\\.\\s*)?(${NUMBER})(?:\\.?\\s*[–-]\\s*(${NUMBER})|((?:\\.?,\\s*${NUMBER})*\\.?\\s+(?:i|ili|te|and)\\s+${NUMBER}))?[a-z]?(?![\\p{L}\\p{N}])`,
  "giu",
);
/** A caption typed by hand names its table: "Tablica 1: …" or "Tablica 1. Gradovi". "Tablica 1. prikazuje …" is a sentence. */
const TYPED_CAPTION = /^\s*(?:Tablica|Tabela|Table|Slika|Figure)\s*(?:broj\s*)?(?:[A-Z]{1,2})?\d+(?:\.\d+)*\s*(\.?:|\.)\s+/iu;
const NEW_SENTENCE = /^\p{P}*\p{Lu}/u;

/** Where the name in a typed caption ends; what follows it can still mention a table. 0 when the paragraph is no caption. */
function typedCaptionEnd(text: string): number {
  const [name = "", mark] = TYPED_CAPTION.exec(text) ?? [];
  return mark && (mark.endsWith(":") || NEW_SENTENCE.test(text.slice(name.length))) ? name.length : 0;
}

function inParentheses(before: string): boolean {
  let open = 0;
  for (const char of before) open = char === "(" ? open + 1 : char === ")" ? Math.max(0, open - 1) : open;
  return open > 0;
}

function covers(match: RegExpMatchArray, wanted: string): boolean {
  const [, first = "", last, more] = match;
  if (first === wanted) return true;
  if (last !== undefined) {
    const n = Number(wanted);
    return last === wanted || (Number.isInteger(n) && Number(first) < n && n < Number(last));
  }
  // "u tablici 2. I 1 grad": a capital after the full stop starts a new sentence, not a list.
  if (more && /\.\s+\p{Lu}/u.test(more)) return false;
  const numbers: string[] = more?.match(new RegExp(NUMBER, "g")) ?? [];
  return numbers.includes(wanted);
}

/** Every place that points to the table or picture at `pos`, in the order of the text; null when `pos` holds neither. */
export function figureMentions(doc: PmNode, pos: number): FigureMention[] | null {
  const node = doc.nodeAt(pos);
  const kind = node?.type.name;
  if (!node || (kind !== "table" && kind !== "image")) return null;
  const target = crossReferenceTargets(doc).find((item) => item.pos === pos);
  const id: unknown = node.attrs[NODE_ID_ATTRIBUTE];
  const number = target?.text.match(/(?:[A-Z]{1,2})?\d+(?:\.\d+)*$/)?.[0];
  const words = typed(WORDS[kind]);
  const spans: { from: number; to: number; aside: boolean }[] = [];
  doc.descendants((block, at) => {
    // What a table says inside itself does not lead the reader to it.
    if (at === pos) return false;
    if (!block.isTextblock) return true;
    if (block.type.name === "heading" || block.type.name === "codeBlock") return false;
    const found: { from: number; to: number; aside: boolean }[] = [];
    // One character per position, so an index in the text is a position in the block.
    const text = block.textBetween(0, block.content.size, undefined, "\ufffc");
    const aligned = text.length === block.content.size;
    const span = (from: number, length: number) =>
      ({ from: at + 1 + from, to: at + 1 + from + length, aside: aligned && inParentheses(text.slice(0, from)) });
    block.descendants((child, offset) => {
      const inNote = child.type.name === "footnote" && number && typeof child.attrs.text === "string"
        && [...child.attrs.text.matchAll(words)].some((match) => covers(match, number));
      if (inNote || (child.type.name === "crossReference" && id && child.attrs.targetId === id)) {
        found.push(span(offset, child.nodeSize));
      }
    });
    if (number && aligned) {
      const start = typedCaptionEnd(text);
      for (const match of text.matchAll(words)) {
        if (match.index >= start && covers(match, number)) found.push(span(match.index, match[0].length));
      }
    }
    spans.push(...found.sort((a, b) => a.from - b.from));
    return false;
  });
  const headings = numberedHeadings(doc);
  return spans.map((span) => {
    const above = headings.findLast((heading) => heading.pos < span.from);
    return { ...span, chapter: above ? { number: above.number, title: above.title } : null };
  });
}
