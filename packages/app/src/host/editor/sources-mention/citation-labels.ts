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
import { drawnCitations, joinedCitations } from "./citation-text";

export type CitationLabel = { readonly pos: number; readonly size: number; readonly text: string; readonly missing: boolean };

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
  const lines = places.map((_, index) => byIndex.get(index) ?? null);
  const texts = joinedCitations(lines, places.map((place, i) => {
    const before = places[i - 1];
    return before !== undefined && before.pos + before.size === place.pos;
  }));
  return places.map(({ pos, size }, i) => ({ pos, size, text: texts[i]!, missing: lines[i] === null }));
}

export const citationLabelKey = new PluginKey("citationLabels");

export type LabelStyle = { readonly style: CitationStyle; readonly footnote: boolean; readonly name: string | null };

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
        const labels = citationLabels(state.doc, style, footnote);
        const drawn = drawnCitations(labels.map((l) => l.text));
        last = DecorationSet.create(state.doc, labels.map((l, i) =>
          Decoration.node(l.pos, l.pos + l.size, { class: footnote ? "cite cite-fn" : l.missing ? "cite cite-missing" : "cite", "data-cite-label": drawn[i]! })));
        return last;
      },
    },
  });
}
