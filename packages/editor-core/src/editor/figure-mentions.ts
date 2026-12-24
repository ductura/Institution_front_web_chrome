import type { Node as PmNode } from "@tiptap/pm/model";

import { numberedHeadings } from "./chapter-numbers";
import { crossReferenceTargets } from "./cross-references";
import { NODE_ID_ATTRIBUTE } from "./interop";

/** ED-POB-128: one place in the text that points to a table or a picture. `chapter` is the heading above it. */
export type FigureMention = { from: number; to: number; chapter: { number: string; title: string } | null };

const WORDS = {
  table: "tablic(?:a|e|i|u|om|ama)|tabel(?:a|e|i|u|om|ama)|tabl?\\.|tables?",
  image: "slik(?:a|e|i|u|om|ama)|slici|sl\\.|figures?|fig\\.",
} as const;
const NUMBER = "\\d+(?:\\.\\d+)*";
/** "slika 1", "slika 1a", "tablice 1, 2 i 4", "slike 1–3"; a bare comma is not a list ("u tablici 1, 5 gradova"). */
const typed = (words: string) => new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${words})\\s*(?:broj\\s+|br\\.\\s*)?(${NUMBER})(?:\\s*[–-]\\s*(${NUMBER})|((?:,\\s*${NUMBER})*\\s+(?:i|ili|te|and)\\s+${NUMBER}))?[a-z]?(?![\\p{L}\\p{N}])`,
  "giu",
);
/** A caption typed by hand is not a mention of the table it names. */
const TYPED_CAPTION = /^\s*(?:Tablica|Tabela|Table|Slika|Figure)\s*(?:broj\s*)?\d+(?:\.\d+)*\s*[.:]\s/iu;

function covers(match: RegExpMatchArray, wanted: string): boolean {
  const [, first = "", last, more] = match;
  if (first === wanted) return true;
  if (last !== undefined) {
    const n = Number(wanted);
    return last === wanted || (Number.isInteger(n) && Number(first) < n && n < Number(last));
  }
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
  const number = target?.text.match(/[\d.]+$/)?.[0];
  const words = typed(WORDS[kind]);
  const spans: { from: number; to: number }[] = [];
  doc.descendants((block, at) => {
    // What a table says inside itself does not lead the reader to it.
    if (at === pos) return false;
    if (!block.isTextblock) return true;
    if (block.type.name === "heading" || block.type.name === "codeBlock") return false;
    const found: { from: number; to: number }[] = [];
    block.descendants((child, offset) => {
      const inNote = child.type.name === "footnote" && number && typeof child.attrs.text === "string"
        && [...child.attrs.text.matchAll(words)].some((match) => covers(match, number));
      if (inNote || (child.type.name === "crossReference" && id && child.attrs.targetId === id)) {
        found.push({ from: at + 1 + offset, to: at + 1 + offset + child.nodeSize });
      }
    });
    // One character per position, so an index in the text is a position in the block.
    const text = block.textBetween(0, block.content.size, undefined, "\ufffc");
    if (number && text.length === block.content.size && !TYPED_CAPTION.test(text)) {
      for (const match of text.matchAll(words)) {
        if (covers(match, number)) found.push({ from: at + 1 + match.index, to: at + 1 + match.index + match[0].length });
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
