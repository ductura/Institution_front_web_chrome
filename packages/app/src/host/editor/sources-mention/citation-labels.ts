/**
 * ED-CIJELI (C-45, prototype app.js paintCite/citeInner): the visible text of a citation in the body, "(Autor, 2020)" or,
 * with a secondary source, "(Bell, 1973, cit. prema Autor, 2020)". Display only: a decoration reads the text from the
 * sources of the document and the style; nothing is written to the document, and old documents (no `via`) look as before.
 * The editor-core atom stays an empty span, so the export and the canonical document do not change. Only a copy carries the
 * text inside that span, so a work without the source still says who is cited (editor-core `pastedCitations`).
 */
import { getTextBetween, getTextSerializersFromSchema } from "@tiptap/core";
import { footnoteWords, type FootnoteLike } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import { DOMSerializer, type Node as PmNode, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

import { CELL_CITATIONS, FOOTNOTE_CITED } from "../../../../../editor-core/src/editor/paste-citations.ts";
import { cellOf, citedOn, type CellPlace, type CitedFields } from "../../../../../editor-core/src/document/citation/cited-on.ts";
import { cellSourceText, type CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { cellCitationsOf, type CitationLocatorKind, type DocumentSource } from "../../../../../editor-core/src/document/document/schema.ts";
import type { CellLabel } from "../../../../../editor-core/src/editor/table-view.ts";
import { insertCitation, type citationRange } from "@/components/editor/citations/citation-document";
import { styledLiterature, submittedReferences, toSource } from "../bibliography/student/styled-entries";
import { citationStyleOf } from "../citation-styles/catalog";
import { drawnCitations, joinedCitations, MISSING_SOURCE } from "./citation-text";
import { citationsInFootnote } from "./footnote-citations";

/** With `cell`, the citation of a table's cell (R-79): `pos` and `size` are those of the table. */
export type CitationLabel = { readonly pos: number; readonly size: number; readonly text: string; readonly missing: boolean; readonly cell?: CellPlace };

/** Labels of every citation of `doc`, in text order. A source the style cannot format is shown as missing, never invented. */
export function citationLabels(doc: PmNode, style: CitationStyle, footnote = false): CitationLabel[] {
  const places: { pos: number; size: number; number: number; cited: CitedFields; cell: CellPlace | undefined }[] = [];
  let number = 0;
  doc.descendants((node, pos) => {
    if (node.type.name === "footnote") number += 1;
    if (node.type.name === "citation") number += 1;
    for (const cited of citedOn(node)) if (typeof cited.sourceId === "string") places.push({ pos, size: node.nodeSize, number, cited, cell: cellOf(cited) });
    return node.type.name !== "citation";
  });
  if (places.length === 0) return [];
  // ED-CIJELI (C-63, prototype acad.js .cfn / data-n): in the footnote system a citation is its note number, counted over
  // citations and plain footnotes together. A source that is not in the list still gets its number (its note says so).
  // A table's cell has no note: its source stands there in full.
  const inCells = places.some(({ cell }) => cell);
  if (footnote && !inCells) return places.map((p) => ({ pos: p.pos, size: p.size, text: String(p.number), missing: false }));
  const { citations, basic } = styledLiterature(doc.toJSON(), style);
  const byIndex = new Map(citations.map((c) => [c.index, c.text]));
  const lines = places.map(({ cited, cell, number: note }, index) => {
    if (!footnote) return byIndex.get(index) ?? null;
    return cell ? (basic ? null : sourceInCell(doc, cited, style)) ?? byIndex.get(index) ?? null : String(note);
  });
  const texts = joinedCitations(lines, places.map((place, i) => {
    const before = places[i - 1];
    return before !== undefined && !before.cell && !place.cell && before.pos + before.size === place.pos;
  }));
  return places.map(({ pos, size, cell }, i) => ({ pos, size, text: texts[i]!, missing: lines[i] === null, ...(cell && { cell }) }));
}

function sourceInCell(doc: PmNode, cited: CitedFields, style: CitationStyle): string | null {
  const raw = (doc.attrs.sources as readonly Record<string, unknown>[] | null)?.find(({ id }) => id === cited.sourceId);
  const source = raw && toSource(raw);
  return source ? cellSourceText(cited, { ...source, id: raw.id } as DocumentSource, style) : null;
}

export const citationLabelKey = new PluginKey("citationLabels");

export type LabelStyle = { readonly style: CitationStyle; readonly footnote: boolean; readonly name: string | null };

/** What a citation put at `range` would read as in the text, with the style the sheet shows; null when that is not known. */
export function citationPreview(state: EditorState, range: NonNullable<ReturnType<typeof citationRange>>, sourceId: string, page: string, via: string, locatorKind?: CitationLocatorKind): { text: string; styleName: string | null } | null {
  const shown = citationLabelKey.get(state)?.spec.labelStyle?.() as LabelStyle | undefined;
  const tr = shown && insertCitation(state, range, sourceId, page, via, false, undefined, locatorKind);
  if (!tr) return null;
  const label = citationLabels(tr.doc, shown.style, shown.footnote).find((l) => l.pos >= range.from && tr.doc.nodeAt(l.pos)?.attrs.sourceId === sourceId);
  if (!label || label.missing) return null;
  // Beside another citation the two are drawn as one bracket; the window shows this one alone.
  const start = label.text.startsWith("; ") ? `(${label.text.slice(2)}` : label.text;
  return { text: start.startsWith("(") && !start.endsWith(")") ? `${start})` : start, styleName: shown.name };
}

type CitedAttrs = Readonly<Partial<Record<"sourceId" | "locator" | "via" | "locatorKind" | "prefix" | "suffix" | "suppressAuthor" | "also", unknown>>>;
const citeFields = (attrs: CitedAttrs) => [attrs.sourceId, attrs.locator, attrs.via, attrs.locatorKind, attrs.prefix, attrs.suffix, attrs.suppressAuthor];
const citeKey = (attrs: CitedAttrs) => JSON.stringify([citeFields(attrs), Array.isArray(attrs.also) ? attrs.also.map(citeFields) : []]);

/**
 * The whole text of every citation of `doc` by its attributes, each with its own brackets; a source with no text is left out.
 * Never a bare number: in another work the same number is another source, so a numeric style gives the author and the year,
 * with the page as those styles write it ("str. 7") and no letter of the year, which its reader never saw.
 * The citations inside formatted footnotes are read after those of the body, whose texts stay as the sheet shows them.
 */
function citationTexts(doc: PmNode, style: CitationStyle): Map<string, string> {
  const keys: string[] = [];
  const inNotes: ReturnType<typeof citationsInFootnote> = [];
  doc.descendants((node) => {
    for (const cited of citedOn(node)) if (typeof cited.sourceId === "string") keys.push(citeKey(cited));
    inNotes.push(...citationsInFootnote(node));
  });
  const worded: CitationStyle = style.style === "numeric" ? { ...citationStyleOf("apa")!, yearLetters: false } : style;
  const json = doc.toJSON();
  const basic = submittedReferences(json);
  if (basic) {
    const texts = new Map<string, string>();
    for (const [node, text] of basic.citations) if (node.type === "citation") texts.set(citeKey(node), text);
    return texts;
  }
  const texts = new Map(styledLiterature(json, worded).citations.map(({ index, text }) => [keys[index]!, text]));
  if (inNotes.length === 0) return texts;
  const all = { ...json, content: [...json.content, { type: "paragraph", content: inNotes.map((attrs) => ({ type: "citation", attrs })) }] };
  for (const { index, text } of styledLiterature(all, worded).citations) {
    const cited = inNotes[index - keys.length];
    if (cited && !texts.has(citeKey(cited))) texts.set(citeKey(cited), text);
  }
  return texts;
}

/**
 * The editor's own clipboard form, with the text of a citation inside its span, the same in the footnote system. A
 * formatted footnote carries the texts of its citations beside its content, and a table the citations of its cells with their
 * texts, which its drawn cells show too. Without a document the texts are left out.
 */
export function copySerializer(schema: Schema, getStyle: () => CitationStyle, getDoc: () => PmNode | undefined): DOMSerializer {
  const { nodes, marks } = DOMSerializer.fromSchema(schema);
  const { citation: plain, footnote, table } = nodes;
  if (!plain) return DOMSerializer.fromSchema(schema);
  let read: { doc: PmNode; style: CitationStyle; texts: Map<string, string> } | null = null;
  const textOf = (cited: Parameters<typeof citeKey>[0]): string => {
    const doc = getDoc();
    if (!doc) return "";
    const style = getStyle();
    if (read?.doc !== doc || read.style !== style) read = { doc, style, texts: citationTexts(doc, style) };
    return read.texts.get(citeKey(cited)) ?? "";
  };
  return new DOMSerializer({ ...nodes, citation: (node) => {
    const [tag, attrs] = plain(node) as unknown as [string, Record<string, string>];
    return [tag, attrs, textOf(node.attrs)];
  }, ...(footnote ? { footnote: (node: PmNode) => {
    const [tag, attrs] = footnote(node) as unknown as [string, Record<string, string>];
    const cited = citationsInFootnote(node);
    return [tag, cited.length > 0 && getDoc() ? { ...attrs, [FOOTNOTE_CITED]: JSON.stringify(cited.map(textOf)) } : attrs];
  } } : {}), ...(table ? { table: (node: PmNode) => {
    const spec = table(node) as unknown as [string, Record<string, string>, unknown];
    const cited = cellCitationsOf(node.attrs).map(({ type: _, ...own }) => ({ ...own, text: textOf(own) }));
    if (cited.length === 0) return spec as unknown as ReturnType<typeof table>;
    const rows = (node.attrs.rows as string[][]).map((row) => [...row]);
    for (const { row, column, text } of cited) rows[row]![column] = [rows[row]![column], text].filter(Boolean).join(" ");
    const drawn = table(node.type.create({ ...node.attrs, rows })) as unknown as [string, unknown, unknown];
    return [spec[0], { ...spec[1], [CELL_CITATIONS]: JSON.stringify(cited) }, drawn[2]] as unknown as ReturnType<typeof table>;
  } } : {}) }, marks);
}

/**
 * ED-POB-37: a textarea (the note field) receives only text/plain. Keep the names of the sources
 * and the words of notes there too, without nesting a note, sending HTML to the field or changing
 * the native paste event. Like Tiptap, take only the selected ranges, in document order.
 */
export function copyFieldText({ doc, selection, schema }: EditorState, style?: CitationStyle): string {
  const textSerializers = getTextSerializersFromSchema(schema);
  if (style) {
    let labels: Map<string, string> | undefined;
    const cite = (attrs: Parameters<typeof citeKey>[0]) => {
      labels ??= citationTexts(doc, style);
      return labels.get(citeKey(attrs)) || MISSING_SOURCE;
    };
    textSerializers.citation = ({ node }) => cite(node.attrs);
    textSerializers.footnote = ({ node }) => `[${footnoteWords(node.attrs as FootnoteLike, cite)}]`;
  }
  return [...selection.ranges].sort((a, b) => a.$from.pos - b.$from.pos)
    .map(({ $from, $to }) => getTextBetween(doc, { from: $from.pos, to: $to.pos }, { textSerializers }))
    .join("\n\n");
}

/** ProseMirror uses the first clipboardTextSerializer. Register before Tiptap's default. */
export const beforePlainCopy = (plugin: Plugin, plugins: readonly Plugin[]) => [plugin, ...plugins];

/** The decorations, recomputed only when the document changes. `getStyle` is read on every recompute. With `schema`, a copy carries the texts. */
export function citationLabelPlugin(getStyle: () => CitationStyle, getFootnote: () => boolean = () => false, getName: () => string | null = () => null, schema?: Schema): Plugin {
  let view: EditorView | null = null;
  let lastDoc: PmNode | null = null;
  let lastStyle: CitationStyle | null = null;
  let lastFootnote = false;
  let last = DecorationSet.empty;
  return new Plugin({
    key: citationLabelKey,
    labelStyle: (): LabelStyle => ({ style: getStyle(), footnote: getFootnote(), name: getName() }),
    view: (opened) => { view = opened; return { destroy: () => { view = null; } }; },
    props: {
      ...(schema ? {
        clipboardSerializer: copySerializer(schema, getStyle, () => view?.state.doc),
        clipboardTextSerializer: (_slice: unknown, owner: EditorView) => copyFieldText(owner.state, getStyle()),
      } : {}),
      decorations(state) {
        const style = getStyle();
        const footnote = getFootnote();
        if (state.doc === lastDoc && style === lastStyle && footnote === lastFootnote) return last;
        lastDoc = state.doc;
        lastStyle = style;
        lastFootnote = footnote;
        const labels = citationLabels(state.doc, style, footnote);
        const drawn = drawnCitations(labels.map((l) => l.text));
        const cells = new Map<number, { size: number; labels: CellLabel[] }>();
        const inText = labels.flatMap((l, i) => {
          if (!l.cell) return [Decoration.node(l.pos, l.pos + l.size, { class: footnote ? "cite cite-fn" : l.missing ? "cite cite-missing" : "cite", "data-cite-label": drawn[i]! })];
          const own = cells.get(l.pos) ?? { size: l.size, labels: [] };
          own.labels.push({ ...l.cell, text: drawn[i]!, missing: l.missing });
          cells.set(l.pos, own);
          return [];
        });
        // As JSON, so that an unchanged set of labels is the same decoration and the table is left alone.
        last = DecorationSet.create(state.doc, [...inText, ...[...cells].map(([pos, own]) =>
          Decoration.node(pos, pos + own.size, {}, { cellLabels: JSON.stringify(own.labels) }))]);
        return last;
      },
    },
  });
}
