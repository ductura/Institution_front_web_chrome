/**
 * ED-CIJELI (C-45, prototype app.js paintCite/citeInner): the visible text of a citation in the body, "(Autor, 2020)" or,
 * with a secondary source, "(Bell, 1973, cit. prema Autor, 2020)". Display only: a decoration reads the text from the
 * sources of the document and the style; nothing is written to the document, and old documents (no `via`) look as before.
 * The editor-core atom stays an empty span, so copy, export and the canonical document do not change.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { styledLiterature } from "../bibliography/student/styled-entries";

export type CitationLabel = { readonly pos: number; readonly size: number; readonly text: string; readonly missing: boolean };

const MISSING = "(izvor nije u popisu)";

/** Labels of every citation of `doc`, in text order. A source the style cannot format is shown as missing, never invented. */
export function citationLabels(doc: PmNode, style: CitationStyle): CitationLabel[] {
  const places: { pos: number; size: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "citation" && typeof node.attrs.sourceId === "string") places.push({ pos, size: node.nodeSize });
    return node.type.name !== "citation";
  });
  if (places.length === 0) return [];
  const { citations } = styledLiterature(doc.toJSON(), style);
  const byIndex = new Map(citations.map((c) => [c.index, c.text]));
  return places.map((place, index) => {
    const text = byIndex.get(index);
    return { ...place, text: text ?? MISSING, missing: text === undefined };
  });
}

export const citationLabelKey = new PluginKey("citationLabels");

/** The decorations, recomputed only when the document changes. `getStyle` is read on every recompute. */
export function citationLabelPlugin(getStyle: () => CitationStyle): Plugin {
  let lastDoc: PmNode | null = null;
  let lastStyle: CitationStyle | null = null;
  let last = DecorationSet.empty;
  return new Plugin({
    key: citationLabelKey,
    props: {
      decorations(state) {
        const style = getStyle();
        if (state.doc === lastDoc && style === lastStyle) return last;
        lastDoc = state.doc;
        lastStyle = style;
        last = DecorationSet.create(state.doc, citationLabels(state.doc, style).map((l) =>
          Decoration.node(l.pos, l.pos + l.size, { class: l.missing ? "cite cite-missing" : "cite", "data-cite-label": l.text })));
        return last;
      },
    },
  });
}
