/**
 * ED-POB-168 (EF-157): the sentences that send the reader to a table, with the numbers the table does not hold.
 * Which places mention a table comes from figure-mentions.ts, what counts as the same number from Lekta (tablica.mjs);
 * this file only joins them. Advice for the student: nothing is sent, kept or counted anywhere.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import { crossReferenceTargets } from "../../../../../editor-core/src/editor/cross-references";
import { figureMentions } from "../../../../../editor-core/src/editor/figure-mentions";
import { numbersOutsideTables, valuesIn, type TableNumbers } from "../../../../../lekta/ductura/tablica.mjs";
import { workTexts } from "../own-sources/work-text";

export type OutsideNumber = {
  /** Position of the paragraph, and the offset of the number in its text (as `findNow` reads them). */
  readonly pos: number; readonly offset: number;
  readonly number: string; readonly sentence: string;
};
export type TableCheck = { /** Sentences that mention a table: with none there is nothing to say. */ readonly mentions: number;
  /** Numbers that were really compared with a table. */ readonly checked: number; readonly found: readonly OutsideNumber[] };

/** The same boundary as Lekta's sentences. */
const SENTENCE_END = /([.!?])\s+(?=\p{Lu})/gu;
/** A source in the sentence: the number is then the author's, not the table's. */
const TYPED_CITATION = /\([^()]*\d{4}[^()]*\)|\[\d+[\d,\s–-]*\]/u;
/** A table, picture or appendix that is not one of the compared tables: the number may stand there. */
const OTHER_FIGURE = /(?:tablic|tabel|tabl?\.|slik|slici|sl\.|grafikon|graf|dijagram|shem|prilo[gz])[\p{L}]*\s*(?:broj\s+|br\.\s*)?\d/iu;

function sentencesOf(text: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let from = 0;
  for (const m of text.matchAll(SENTENCE_END)) {
    out.push({ from, to: m.index + 1 });
    from = m.index + m[0].length;
  }
  return [...out, { from, to: text.length }];
}

type Table = TableNumbers & { readonly name: string; readonly places: readonly { from: number; to: number }[] };

function tablesOf(doc: PmNode): Table[] {
  const names = new Map(crossReferenceTargets(doc).map((target) => [target.pos, target.text]));
  const tables: Table[] = [];
  doc.forEach((node, pos) => {
    const rows: unknown = node.attrs.rows;
    if (node.type.name !== "table" || !Array.isArray(rows)) return;
    tables.push({
      rows: rows as string[][], header: node.attrs.header === true, title: String(node.attrs.title ?? ""),
      name: names.get(pos) ?? "", places: figureMentions(doc, pos) ?? [],
    });
  });
  return tables;
}

/** `from` and `end` are the positions of the chosen chapter; the numbers told elsewhere are read from the whole work. */
export function numbersOutsideMentionedTables(doc: PmNode, from = 0, end = Infinity): TableCheck {
  const tables = tablesOf(doc);
  if (!tables.some((table) => table.places.length > 0)) return { mentions: 0, checked: 0, found: [] };

  const sentences = workTexts(doc).flatMap(({ pos, text }) =>
    sentencesOf(text).map((s) => ({ pos, offset: s.from, text: text.slice(s.from, s.to), values: valuesIn(text.slice(s.from, s.to)) })));
  const told = new Map<number, number>();
  const tell = (values: Iterable<number>) => { for (const value of values) told.set(value, (told.get(value) ?? 0) + 1); };
  for (const sentence of sentences) tell(sentence.values);
  for (const table of tables) tell(valuesIn(table.rows.flat().join("\n")));

  let mentions = 0, checked = 0;
  const found: OutsideNumber[] = [];
  for (const sentence of sentences) {
    if (sentence.pos < from || sentence.pos >= end) continue;
    const start = sentence.pos + 1 + sentence.offset, stop = start + sentence.text.length;
    const mentioned = tables.flatMap((table) => {
      const places = table.places.filter((p) => p.from >= start && p.to <= stop);
      return places.length > 0 ? [{ table, places }] : [];
    });
    if (mentioned.length === 0) continue;
    mentions += 1;
    const places = mentioned.flatMap((m) => m.places);
    let other = false;
    let shown = sentence.text;
    doc.nodesBetween(start, stop, (node, at) => {
      const name = node.type.name;
      if (name === "citation" || name === "footnote" || (name === "crossReference" && !places.some((p) => p.from === at))) other = true;
    });
    // "Tablica 2" is a name, not a number of the sentence; one unit for one unit keeps the offsets.
    const text = places.reduce((t, p) => t.slice(0, p.from - start) + " ".repeat(p.to - p.from) + t.slice(p.to - start), sentence.text);
    // An inserted reference is not text of the paragraph; the sentence in the list still says which table it means.
    for (const { table, at } of mentioned.flatMap((m) => m.places.map((p) => ({ table: m.table, at: p.from }))).sort((a, b) => b.at - a.at)) {
      if (doc.nodeAt(at)?.type.name === "crossReference") shown = `${shown.slice(0, at - start)}${table.name}${shown.slice(at - start + 1)}`;
    }
    if (other || TYPED_CITATION.test(text) || OTHER_FIGURE.test(text)) continue;
    const elsewhere = new Set([...told].filter(([value, count]) => count > (sentence.values.has(value) ? 1 : 0)).map(([value]) => value));
    const result = numbersOutsideTables(text, mentioned.map((m) => m.table), elsewhere);
    checked += result.checked;
    for (const n of result.outside) {
      found.push({
        pos: sentence.pos, offset: sentence.offset + n.from, number: n.raw,
        sentence: shown.replace(/\s+/gu, " ").trim(),
      });
    }
  }
  return { mentions, checked, found };
}
