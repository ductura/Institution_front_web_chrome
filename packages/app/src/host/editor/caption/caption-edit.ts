// ED-POB-94: the caption of a table, a picture or a listing as fields: which it has, where it stands on the sheet, and
// one undo step that writes only what the student changed.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";

import { isAllowedTrimmedText } from "../../../../../editor-core/src/document/document/forbidden";
import { MAX_FIGURE_TEXT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { tidyCaption } from "../code-block/code-commands";
import { MAX_CODE_CAPTION_CODE_POINTS } from "../code-block/highlight";

export type CaptionKind = "table" | "image" | "codeBlock";
export type CaptionField = "title" | "source" | "alt" | "caption";
export type CaptionValues = Partial<Record<CaptionField, string>>;

/** Asks the host to open the caption of the block at `pos` (the buttons that have no caption under the pointer). */
export const CAPTION_EVENT = "ductura-caption";
export type CaptionEventDetail = { readonly pos: number; readonly field?: CaptionField };
export const askForCaption = (dom: HTMLElement, detail: CaptionEventDetail) =>
  dom.dispatchEvent(new CustomEvent<CaptionEventDetail>(CAPTION_EVENT, { bubbles: true, detail }));

export const isCaptionKind = (name: string): name is CaptionKind => name === "table" || name === "image" || name === "codeBlock";

/** The fields of a block's caption, in the order they are read; a picture has `alt` only in the document that holds it. */
export function captionFields(node: PmNode): readonly CaptionField[] {
  if (node.type.name === "codeBlock") return ["caption"];
  return node.type.name === "image" && "alt" in node.attrs ? ["title", "source", "alt"] : ["title", "source"];
}

export const captionLimit = (field: CaptionField) => (field === "caption" ? MAX_CODE_CAPTION_CODE_POINTS : MAX_FIGURE_TEXT_CODE_POINTS);

export function captionValues(node: PmNode): CaptionValues {
  return Object.fromEntries(captionFields(node).map((name) => [name, typeof node.attrs[name] === "string" ? node.attrs[name] : ""]));
}

/** The drawn places a click opens, and the field each one is. */
const PLACES: readonly (readonly [selector: string, field: CaptionField])[] = [
  ['[data-atom="table"] caption', "title"], ["[data-table-source]", "source"],
  ["figure[data-image] figcaption", "title"], ["figure[data-image] > small", "source"],
  ["figure[data-image] > [data-image-alt]", "alt"],
  ["[data-code-title]", "caption"],
];

/** The block and the field under a click on a drawn caption or source; null anywhere else. */
export function captionAt(editor: Editor, target: EventTarget | null): { pos: number; field: CaptionField; place: HTMLElement } | null {
  if (!(target instanceof Element) || !editor.view.dom.contains(target)) return null;
  for (const [selector, field] of PLACES) {
    const place = target.closest<HTMLElement>(selector);
    const block = place?.closest<HTMLElement>('[data-atom="table"], figure[data-image], [data-code-block]');
    if (!place || !block) continue;
    const pos = blockPos(editor, block);
    if (pos !== null) return { pos, field, place };
  }
  return null;
}

function blockPos(editor: Editor, block: HTMLElement): number | null {
  let found: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (isCaptionKind(node.type.name) && editor.view.nodeDOM(pos) === block) found = pos;
    return found === null && !node.isTextblock;
  });
  return found;
}

/** The drawn caption of a block, or the block itself when it shows none (a source that is still empty). */
export function captionPlace(editor: Editor, pos: number, field: CaptionField): HTMLElement | null {
  const block = editor.view.nodeDOM(pos);
  if (!(block instanceof HTMLElement)) return null;
  const drawn = (wanted: CaptionField) => PLACES.filter(([, name]) => name === wanted)
    .map(([selector]) => block.querySelector<HTMLElement>(selector)).find((place) => place && !place.hidden);
  return drawn(field) ?? drawn("title") ?? block;
}

/** The session has ended and the sheet was emptied for the next person: no word of this work may be shown any more. */
export const isSheetCleared = (editor: Editor): boolean => !editor.isDestroyed && !editor.isEditable && editor.isEmpty;

/** Writes the changed fields as one undo step; false when the block is gone or the document refuses the text. */
export function saveCaption(editor: Editor, block: { pos: number; node: PmNode }, values: CaptionValues): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const node = editor.state.doc.nodeAt(block.pos);
  // A new block gets its id a moment after it is drawn, so an id that was still missing says nothing.
  const id: unknown = block.node.attrs.nodeId;
  if (!node || node.type !== block.node.type || (id != null && node.attrs.nodeId !== id)) return false;
  const before = captionValues(node);
  const next: Record<string, string | null> = {};
  for (const field of captionFields(node)) {
    const tidy = tidyCaption(values[field]);
    if ((tidy ?? "") === before[field]) continue;
    if (tidy !== null && !isAllowedTrimmedText(tidy, captionLimit(field))) return false;
    next[field] = tidy;
  }
  if (Object.keys(next).length === 0) return true;
  const beforeSave = editor.state.doc;
  editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(block.pos, undefined, { ...node.attrs, ...next }));
  return editor.state.doc !== beforeSave;
}
