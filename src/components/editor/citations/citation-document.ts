import { Fragment } from "@tiptap/pm/model";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import { isAllowedText } from "@/domain/document/forbidden";
import { isSourceId, MAX_CITATION_LOCATOR_CODE_POINTS, type CitationPurpose } from "@/domain/document/schema";
import type { CitationLocatorKind } from "../../../../packages/editor-core/src/document/document/schema";
import { CITATION } from "@/editor";
import { asAppChange } from "../origin/origin-tracker";

export function validCitationPage(page: string) {
  return page === "" || isAllowedText(page, MAX_CITATION_LOCATOR_CODE_POINTS);
}

/** ED-CIJELI (prototype sources2.js "Citirano prema"): empty, or 1 to MAX_CITATION_VIA_CODE_POINTS allowed code points, trimmed. */
export function validCitationVia(via: string) {
  return via === "" || (via === via.trim() && isAllowedText(via, 200));
}

export function citationRange(state: EditorState) {
  const { selection } = state;
  const { $from, $to } = selection;
  const type = state.schema.nodes[CITATION];
  if (!(selection instanceof TextSelection) || !type || !$from.sameParent($to) ||
      !$from.parent.isTextblock || !$from.parent.canReplaceWith($from.index(), $to.index(), type)) return null;
  return { doc: state.doc, from: $from.pos, to: $to.pos };
}

export function insertCitation(state: EditorState, saved: NonNullable<ReturnType<typeof citationRange>>,
  sourceId: string, page: string, via = "", afterSelection = false, purpose?: CitationPurpose, locatorKind?: CitationLocatorKind) {
  const range = citationRange(state);
  const type = state.schema.nodes[CITATION];
  const sources: unknown = state.doc.attrs.sources;
  if (!range || !type || range.doc !== saved.doc || range.from !== saved.from || range.to !== saved.to ||
      !isSourceId(sourceId) || !validCitationPage(page) || !validCitationVia(via.trim()) ||
      !Array.isArray(sources) || !sources.some((source) => source?.id === sourceId)) return null;

  const secondary = via.trim();
  // `via` exists from document schema v3; an older schema has no such attribute, and the field is not offered there.
  const citation = type.create({ sourceId, locator: page === "" ? null : page, ...(secondary !== "" && "via" in type.spec.attrs! ? { via: secondary } : {}),
    // R-190: `purpose` exists in document schema v5 only; there is no default.
    ...(purpose && "purpose" in type.spec.attrs! ? { purpose } : {}),
    // Without a locator there is no place to name, and a page is what a citation without a kind means.
    ...(page !== "" && locatorKind && locatorKind !== "page" && "locatorKind" in type.spec.attrs! ? { locatorKind } : {}) });
  // The citation and its space are the application's: no kind of origin (ORIG-VRSTA-WEB).
  const before = state.selection.$from.nodeBefore?.text;
  const after = state.selection.$to.nodeAfter?.text;
  const prefix = afterSelection && before && !/\s$/u.test(before) ? [state.schema.text(" ")] : [];
  const suffix = afterSelection && after && /^[\s.,;:!?)]/u.test(after) ? [] : [state.schema.text(" ")];
  const content = Fragment.fromArray([...prefix, citation, ...suffix]);
  const tr = asAppChange(state.tr.replaceWith(range.from, range.to, content));
  return tr.setSelection(TextSelection.create(tr.doc, range.from + content.size)).scrollIntoView();
}

/** `insertCitation` at a place of its own, wherever the caret stands; null where a citation cannot stand. */
export function insertCitationAt(state: EditorState, at: number, sourceId: string, page = "", spaced = false) {
  if (at < 0 || at > state.doc.content.size || !state.doc.resolve(at).parent.inlineContent) return null;
  const placed = state.apply(state.tr.setSelection(TextSelection.create(state.doc, at)));
  const range = citationRange(placed);
  return range && insertCitation(placed, range, sourceId, page, "", spaced);
}
