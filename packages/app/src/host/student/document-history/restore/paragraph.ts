// R19, R-12: one paragraph that an earlier version has and the work no longer does comes back at the end
// of the open text, where the author then decides its place. It is an ordinary new change of the author, saved by the editor's own save path: nothing is
// removed and no earlier version changes. The restored text takes the origins the server keeps for that
// version, as a restore of the whole version does (ORIG-VRACANJE-WEB).
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import type { OriginSegment } from "../../../../../../../src/client/origin-segments.ts";
import { asAppChange, asRestore, canonicalTextBlocks } from "@/components/editor/origin/origin-tracker";
import type { SheetDocument } from "@/components/editor/evidence-session";
import { asParagraphRestore } from "@/components/editor/paragraph-restore";
import { insertStoredParagraph } from "@/editor";

import { restoredDocumentTransaction } from "./restore-editor";

export type StoredVersion = { readonly document: SheetDocument; readonly origins: readonly OriginSegment[] };

/** `whole`: all of it can come back. A footnote, citation or image may point at something the work no longer has. */
export type MissingParagraph = { readonly id: string; readonly text: string; readonly whole: boolean };

/** Whether the paragraph is text and nothing else, so putting it back loses nothing (`insertStoredParagraph` refuses the rest). */
function isWhole(node: PmNode): boolean {
  let whole = true;
  node.forEach((child) => { whole &&= child.isText; });
  return whole;
}

/** The paragraphs of the version the work no longer has, those that stand on the sheet itself; an empty one is not worth a row. */
function missing(editor: Editor, version: StoredVersion): readonly PmNode[] {
  const restored = restoredDocumentTransaction(editor, version.document, version.origins)?.doc;
  if (restored === undefined) return [];
  const here = new Set<unknown>();
  editor.state.doc.descendants((node) => { if (node.attrs.nodeId) here.add(node.attrs.nodeId); });
  const found: PmNode[] = [];
  restored.forEach((node) => {
    const id = node.attrs.nodeId;
    if (node.type.name !== "paragraph" || typeof id !== "string" || here.has(id)) return;
    if (node.textContent.trim() !== "" || !isWhole(node)) found.push(node);
  });
  return found;
}

export function missingParagraphs(editor: Editor, version: StoredVersion): readonly MissingParagraph[] {
  return missing(editor, version).map((node) => ({ id: node.attrs.nodeId as string, text: node.textContent, whole: isWhole(node) }));
}

/** Inserts the paragraph of version `revision` at the end of the work and returns the undo of exactly that insert; null when nothing was inserted. */
export function insertParagraph(editor: Editor, version: StoredVersion, revision: number, id: string): (() => boolean) | null {
  if (!editor.isEditable) return null;
  const node = missing(editor, version).find((found) => found.attrs.nodeId === id);
  if (node === undefined || !isWhole(node)) return null;
  const inserted = insertStoredParagraph(editor.view, version.document, id, editor.state.doc.content.size, (tr) => {
    asRestore(asAppChange(asParagraphRestore(tr, { fromRevision: revision, blockId: id })), { blocks: canonicalTextBlocks(version.document), segments: version.origins });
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
