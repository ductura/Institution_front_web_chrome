/**
 * ED-CIJELI (C-45, prototype app.js paintCite/citeInner): the visible text of a citation in the body, "(Autor, 2020)" or,
 * with a secondary source, "(Bell, 1973, cit. prema Autor, 2020)". Display only: a decoration reads the text from the
 * sources of the document and the style; nothing is written to the document, and old documents (no `via`) look as before.
 * The editor-core atom stays an empty span, so copy, export and the canonical document do not change.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { insertCitation, type citationRange } from "@/components/editor/citations/citation-document";
import { styledLiterature } from "../bibliography/student/styled-entries";

export type CitationLabel = { readonly pos: number; readonly size: number; readonly text: string; readonly missing: boolean };

const MISSING = "(izvor nije u popisu)";

/** Labels of every citation of `doc`, in text order. A source the style cannot format is shown as missing, never invented. */
export function citationLabels(doc: PmNode, style: CitationStyle, footnote = false): CitationLabel[] {
  const places: { pos: number; size: number; number: number }[] = [];
  let number = 0;
  doc.descendants((node, pos) => {
    if (node.type.name === "footnote") number += 1;
    if (node.type.name === "citation") {
      number += 1;
      if (typeof node.attrs.sourceId === "string") places.push({ pos, size: node.nodeSize, number });
    }
    return node.type.name !== "citation";
  });
  if (places.length === 0) return [];
  // ED-CIJELI (C-63, prototype acad.js .cfn / data-n): in the footnote system a citation is its note number, counted over
  // citations and plain footnotes together. A source that is not in the list still gets its number (its note says so).
  if (footnote) return places.map((p) => ({ pos: p.pos, size: p.size, text: String(p.number), missing: false }));
  const { citations } = styledLiterature(doc.toJSON(), style);
  const byIndex = new Map(citations.map((c) => [c.index, c.text]));
  const labels = places.map((place, index) => {
    const text = byIndex.get(index);
    return { pos: place.pos, size: place.size, text: text ?? MISSING, missing: text === undefined };
  });
  // ED-CIJELI (B39, prototype app.js jn/jp, editor.css .cite.jn/.jp): two citations that touch read as one bracket,
  // "(Alfa, 2020; Beta, 1973)": the first loses its closing bracket, the second its opening one and gets "; ".
  // A run of three or more reads as one bracket too, so the joins are found on the unchanged labels first.
  const bracketed = (l: CitationLabel) => !l.missing && l.text.startsWith("(") && l.text.endsWith(")");
  const joinsNext = labels.map((a, i) => {
    const b = labels[i + 1];
    return b !== undefined && a.pos + a.size === b.pos && bracketed(a) && bracketed(b);
  });
  return labels.map((l, i) => {
    let text = l.text;
    if (joinsNext[i]) text = text.slice(0, -1);
    if (i > 0 && joinsNext[i - 1]) text = `; ${text.slice(1)}`;
    return text === l.text ? l : { ...l, text };
  });
}

export const citationLabelKey = new PluginKey("citationLabels");

type LabelStyle = { readonly style: CitationStyle; readonly footnote: boolean; readonly name: string | null };

/** What a citation put at `range` would read as in the text, with the style the sheet shows; null when that is not known. */
export function citationPreview(state: EditorState, range: NonNullable<ReturnType<typeof citationRange>>, sourceId: string, page: string, via: string): { text: string; styleName: string | null } | null {
  const shown = citationLabelKey.get(state)?.spec.labelStyle?.() as LabelStyle | undefined;
  const tr = shown && insertCitation(state, range, sourceId, page, via);
  if (!tr) return null;
  const label = citationLabels(tr.doc, shown.style, shown.footnote).find((l) => l.pos >= range.from && tr.doc.nodeAt(l.pos)?.attrs.sourceId === sourceId);
  if (!label || label.missing) return null;
  // Beside another citation the two are drawn as one bracket; the window shows this one alone.
  const start = label.text.startsWith("; ") ? `(${label.text.slice(2)}` : label.text;
  return { text: start.startsWith("(") && !start.endsWith(")") ? `${start})` : start, styleName: shown.name };
}

/** The decorations, recomputed only when the document changes. `getStyle` is read on every recompute. */
export function citationLabelPlugin(getStyle: () => CitationStyle, getFootnote: () => boolean = () => false, getName: () => string | null = () => null): Plugin {
  let lastDoc: PmNode | null = null;
  let lastStyle: CitationStyle | null = null;
  let lastFootnote = false;
  let last = DecorationSet.empty;
  return new Plugin({
    key: citationLabelKey,
    labelStyle: (): LabelStyle => ({ style: getStyle(), footnote: getFootnote(), name: getName() }),
    props: {
      decorations(state) {
        const style = getStyle();
        const footnote = getFootnote();
        if (state.doc === lastDoc && style === lastStyle && footnote === lastFootnote) return last;
        lastDoc = state.doc;
        lastStyle = style;
        lastFootnote = footnote;
        last = DecorationSet.create(state.doc, citationLabels(state.doc, style, footnote).map((l) =>
          Decoration.node(l.pos, l.pos + l.size, { class: footnote ? "cite cite-fn" : l.missing ? "cite cite-missing" : "cite", "data-cite-label": l.text })));
        return last;
      },
    },
  });
}
