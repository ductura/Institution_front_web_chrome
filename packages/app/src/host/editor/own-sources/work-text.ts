/** ED-POB-168: the paragraphs of the open work as the comparison reads them, and the way back from a found text to the sheet. */
import type { Node as PmNode } from "@tiptap/pm/model";
import { referencesHeading } from "../lekta-core/references-heading";

/** One unit of `text` is one position of the block, so `pos + 1 + offset` is the place in the document. */
export type WorkText = { readonly pos: number; readonly text: string };
export type Range = { readonly from: number; readonly to: number };

/** Anything that is not text (a citation, a note, a line break) stands as spaces: the year of a citation is not a number of the work. */
function flatText(block: PmNode): string {
  let text = "";
  block.forEach((child) => { text += child.isText ? child.text ?? "" : " ".repeat(child.nodeSize); });
  return text;
}

/** The paragraphs and list items before the list of references. Headings, block quotes, tables and images are not compared. */
export function workTexts(doc: PmNode): WorkText[] {
  const blocks: { kind: string; pos: number; text: string }[] = [];
  doc.forEach((node, pos) => { blocks.push({ kind: node.type.name, pos, text: node.isTextblock ? flatText(node) : "" }); });
  const end = referencesHeading(blocks);
  return (end < 0 ? blocks : blocks.slice(0, end))
    .filter((b) => b.kind !== "heading" && b.kind !== "quote" && b.text.trim() !== "")
    .map(({ pos, text }) => ({ pos, text }));
}

// References typed by hand and numbers of tables, figures and pages: not facts a source could hold.
const NOT_FACTS = [
  /\([\p{Lu}][^()]{0,120}?\d{4}[a-z]?[^()]{0,40}\)/gu,
  /\(\d{4}[a-z]?(?:[:,;][^()]{0,30})?\)/gu,
  /\[\d+[\d,\s–-]*\]/gu,
  /(?:tablic|slik|grafikon|graf|prilo[gz]|poglavlj|odjelj|jednadžb|str\.|stranic)[\p{L}]*\s*\d+(?:\.\d+)*/giu,
];
/** The same text with those places blanked out, unit for unit. */
export const withoutReferences = (text: string): string =>
  NOT_FACTS.reduce((t, re) => t.replace(re, (m) => " ".repeat(m.length)), text);

/** Where `text` stands now: in the block it was read from, else in the only other place that has it. Null when it was changed. */
export function findNow(doc: PmNode, pos: number, offset: number, text: string): Range | null {
  const now = workTexts(doc);
  const same = now.find((b) => b.pos === pos);
  const at = (b: WorkText, i: number): Range => ({ from: b.pos + 1 + i, to: b.pos + 1 + i + text.length });
  if (same?.text.startsWith(text, offset)) return at(same, offset);
  const places = now.flatMap((b) => { const i = b.text.indexOf(text); return i < 0 ? [] : [{ b, i }]; });
  const best = places.sort((x, y) => Math.abs(x.b.pos - pos) - Math.abs(y.b.pos - pos))[0];
  return best ? at(best.b, best.i) : null;
}
