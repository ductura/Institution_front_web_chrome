// ED-POB-131: the entries of the index at a text (indexTerm mark): marking one or every occurrence,
// taking it off, and the list of entries the sheet draws.
import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { attributeRule } from "../document/document/validate-marks-v4";

export type IndexTermValues = { readonly term: string; readonly sub?: string; readonly see?: string; readonly seeAlso?: string };
export type IndexRange = { readonly from: number; readonly to: number };
export type IndexTermEntry = IndexTermValues & { readonly positions: readonly number[] };

const NAMES = ["term", "sub", "see", "seeAlso"] as const;
const LEAF = "\ufffc";

/** The fields as the document keeps them: trimmed, empty ones left out; null when one cannot be kept. */
export function indexTermAttrs(values: IndexTermValues): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const name of NAMES) {
    const value = values[name]?.trim();
    if (!value) continue;
    if (!attributeRule("indexTerm", name)(value)) return null;
    out[name] = value;
  }
  return out.term ? out : null;
}

/** The text of a block, one character per position, so a match gives its place. */
function blockText(block: PmNode): string {
  let text = "";
  block.forEach((child) => { text += child.isText ? child.text! : LEAF.repeat(child.nodeSize); });
  return text;
}

/** Every place where the same words stand as whole words, in blocks that can hold an entry. */
export function occurrencesOf(doc: PmNode, words: string): IndexRange[] {
  const needle = words.trim();
  if (needle === "") return [];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "giu");
  const out: IndexRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const type = doc.type.schema.marks.indexTerm;
    if (!type || !node.type.allowsMarkType(type)) return false;
    for (const match of blockText(node).matchAll(pattern)) {
      out.push({ from: pos + 1 + match.index, to: pos + 1 + match.index + match[0].length });
    }
    return false;
  });
  return out;
}

/** The entry that stands on the first marked character of the range, if any. */
export function indexTermAt(doc: PmNode, { from, to }: IndexRange): IndexTermValues | null {
  let found: IndexTermValues | null = null;
  doc.nodesBetween(from, to, (node) => {
    const mark = node.marks.find((m) => m.type.name === "indexTerm");
    if (mark && !found) {
      const kept = Object.fromEntries(NAMES.map((name) => [name, mark.attrs[name]]).filter(([, value]) => value != null));
      found = { ...kept, term: (kept.term as string | undefined) ?? node.text!.trim() } as IndexTermValues;
    }
    return !found;
  });
  return found;
}

/** Marks the selected words (or every occurrence of them) as an entry; null when nothing can be marked. */
export function markIndexTerm(state: EditorState, range: IndexRange, values: IndexTermValues, all: boolean): Transaction | null {
  const type = state.schema.marks.indexTerm;
  const attrs = indexTermAttrs(values);
  if (!type || !attrs) return null;
  const ranges = all ? occurrencesOf(state.doc, state.doc.textBetween(range.from, range.to, " ", " ")) : [range];
  const tr = state.tr;
  for (const { from, to } of ranges) tr.addMark(from, to, type.create(attrs));
  return tr.docChanged ? tr : null;
}

/** Takes the entry off the range, or off every place marked with the same term and sub-term. */
export function unmarkIndexTerm(state: EditorState, range: IndexRange, all: boolean): Transaction | null {
  const type = state.schema.marks.indexTerm;
  const here = indexTermAt(state.doc, range);
  if (!type || !here) return null;
  const tr = state.tr;
  if (!all) tr.removeMark(range.from, range.to, type);
  else {
    state.doc.descendants((node, pos) => {
      const mark = node.isText ? type.isInSet(node.marks) : undefined;
      if (!mark) return true;
      const term = (mark.attrs.term as string | null) ?? node.text!.trim();
      if (term === here.term && (mark.attrs.sub ?? undefined) === here.sub) tr.removeMark(pos, pos + node.nodeSize, type);
      return false;
    });
  }
  return tr.docChanged ? tr : null;
}

type IndexDoc = { descendants: (visit: (node: { text?: string; marks?: readonly { type: { name: string }; attrs: Record<string, unknown> }[] }, pos: number) => boolean | void) => void };

/** The entries of the text, terms and sub-terms in Croatian order, each with the places it is marked at. */
export function indexEntries(doc: IndexDoc): IndexTermEntry[] {
  const entries = new Map<string, { values: IndexTermValues; positions: number[]; end: number }>();
  doc.descendants((node, pos) => {
    const mark = node.marks?.find((m) => m.type.name === "indexTerm");
    if (!mark || node.text === undefined) return true;
    const text = (key: string) => (typeof mark.attrs[key] === "string" ? (mark.attrs[key] as string) : undefined);
    const values = { term: text("term") ?? node.text.trim(), sub: text("sub"), see: text("see"), seeAlso: text("seeAlso") };
    const key = JSON.stringify([values.term, values.sub, values.see, values.seeAlso]);
    const entry = entries.get(key) ?? { values, positions: [], end: -1 };
    entries.set(key, entry);
    // A word cut by bold or italic is one occurrence, not two.
    if (entry.end !== pos) entry.positions.push(pos);
    entry.end = pos + node.text.length;
    return false;
  });
  return [...entries.values()]
    .map(({ values, positions }) => ({ ...values, positions }))
    .sort((a, b) => a.term.localeCompare(b.term, "hr") || (a.sub ?? "").localeCompare(b.sub ?? "", "hr"));
}
