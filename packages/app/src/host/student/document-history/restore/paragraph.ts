// R19: one paragraph that an earlier version has and the work no longer does comes back into the open
// text. It is an ordinary new change of the author, saved by the editor's own save path: nothing is
// removed and no earlier version changes. The restored text takes the origins the server keeps for that
// version, as a restore of the whole version does (ORIG-VRACANJE-WEB).
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import type { OriginSegment } from "../../../../../../../src/client/origin-segments.ts";
import { asAppChange, asRestore, canonicalTextBlocks } from "@/components/editor/origin/origin-tracker";
import type { SheetDocument } from "@/components/editor/evidence-session";
import { insertStoredParagraph } from "@/editor";

import { restoredDocumentTransaction } from "./restore-editor";

export type StoredVersion = { readonly document: SheetDocument; readonly origins: readonly OriginSegment[] };

export type MissingParagraph = {
  readonly id: string;
  readonly text: string;
  /** The words of the block it will follow; null when it goes to the start of the work. */
  readonly after: string | null;
};

type Place = { readonly node: PmNode; readonly at: number; readonly after: PmNode | null };

/** Where each missing paragraph of the version would go. Only plain paragraphs that stand on the sheet itself. */
function places(editor: Editor, version: StoredVersion): readonly Place[] {
  const restored = restoredDocumentTransaction(editor, version.document, version.origins)?.doc;
  if (restored === undefined) return [];
  const here = new Set<unknown>();
  editor.state.doc.descendants((node) => { if (node.attrs.nodeId) here.add(node.attrs.nodeId); });
  const ends = new Map<unknown, number>();
  editor.state.doc.forEach((node, offset) => { ends.set(node.attrs.nodeId, offset + node.nodeSize); });
  const found: Place[] = [];
  let at = 0;
  let after: PmNode | null = null;
  restored.forEach((node) => {
    const id = node.attrs.nodeId;
    const end = ends.get(id);
    if (end !== undefined) { at = end; after = node; return; }
    // A footnote, citation or image inside may point at something the work no longer has.
    let plain = node.type.name === "paragraph" && typeof id === "string" && node.textContent.trim() !== "";
    node.forEach((child) => { plain &&= child.isText; });
    if (plain && !here.has(id)) found.push({ node, at, after });
  });
  return found;
}

export function missingParagraphs(editor: Editor, version: StoredVersion): readonly MissingParagraph[] {
  return places(editor, version).map(({ node, after }) => (
    { id: node.attrs.nodeId as string, text: node.textContent, after: after === null ? null : after.textContent }
  ));
}

/** Inserts the paragraph and returns the undo of exactly that insert; null when nothing was inserted. */
export function insertParagraph(editor: Editor, version: StoredVersion, id: string): (() => boolean) | null {
  if (!editor.isEditable) return null;
  const place = places(editor, version).find(({ node }) => node.attrs.nodeId === id);
  if (place === undefined) return null;
  const { node, at } = place;
  const inserted = insertStoredParagraph(editor.view, version.document, id, at, (tr) => {
    asRestore(asAppChange(tr), { blocks: canonicalTextBlocks(version.document), segments: version.origins });
  });
  if (!inserted) return null;
  return () => {
    if (!editor.isEditable) return false;
    let from: number | null = null;
    editor.state.doc.forEach((child, offset) => { if (child.attrs.nodeId === id && child.eq(node)) from = offset; });
    if (from === null) return false;
    editor.view.dispatch(asAppChange(editor.state.tr.delete(from, from + node.nodeSize)));
    return true;
  };
}
