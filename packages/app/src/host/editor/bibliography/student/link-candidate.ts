import { closeHistory } from "@tiptap/pm/history";
import type { EditorState } from "@tiptap/pm/state";
import { CITATION } from "@/editor";
import { isSourceId } from "@/domain/document/schema";
import { validCitationPage } from "@/components/editor/citations/citation-document";
import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { citationLabelKey, citationLabels } from "../../sources-mention/citation-labels";
import type { CitationPosition } from "./pasted-list";

export type Candidate = CitationPosition & { title: string; sourceId: string };

// The import has already resolved a unique surname/year and checked the source ID.
// Never strip links, formatting or recorded provenance in order to create a citation.
export function canLink(state: EditorState, { from, to, page, sourceId }: Candidate) {
  const { doc } = state;
  const type = state.schema.nodes[CITATION];
  if (!type || page === undefined || !validCitationPage(page) || !isSourceId(sourceId)) return false;
  const start = doc.resolve(from), end = doc.resolve(to);
  if (!start.sameParent(end) || start.parent.type.name !== "paragraph" ||
      !start.parent.canReplaceWith(start.index(), end.index(), type) ||
      start.nodeBefore?.type === type || end.nodeAfter?.type === type) return false;
  const part = doc.slice(from, to).content;
  return part.childCount === 1 && part.firstChild?.isText && part.firstChild.marks.length === 0;
}

// Build only on request, never while typing. The preview and the write use the
// same exact range, including parentheses but excluding all surrounding spaces.
export function planLink(state: EditorState, hit: Candidate) {
  const { sourceId, page, from, to } = hit;
  if (!canLink(state, hit) || !state.doc.attrs.sources?.some((source: { id: string }) => source.id === sourceId)) return null;
  const shown = citationLabelKey.get(state)?.spec.labelStyle?.();
  if (!shown) return null;
  const atom = state.schema.nodes[CITATION]!.create({ sourceId, locator: page || null });
  const tr = asAppChange(closeHistory(state.tr).replaceWith(from, to, atom));
  const label = citationLabels(tr.doc, shown.style, shown.footnote).find((item) => item.pos === from);
  if (!label || label.missing) return null;
  return { tr, text: label.text };
}
