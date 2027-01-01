// ED-POB-169: the mentor's comments from an imported Word file, as tasks for the student. No route keeps them, so they
// live in this browser only (src/client/device-forget.ts clears them at sign-out). Never part of the text or a submission.
import type { Editor } from "@tiptap/core";
import { type Node as PmNode } from "@tiptap/pm/model";

import type { CommentsUnread, ImportPreview } from "../../../../../../src/client/import.ts";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";

export type WordComment = { id: string; nodeId: string | null; quote: string | null; text: string; shortened: boolean; done: boolean };
export type WordImport = { importId: string; fileName: string | null; comments: WordComment[]; unread: CommentsUnread[]; blockIds?: string[] };

const KEY = "ductura.word-comments.";
export const WORD_COMMENTS_CHANGED = "word-comments-changed";

const storage = (): Storage | null => {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
};

export function readWordComments(workId: string): WordImport[] {
  try {
    const found: unknown = JSON.parse(storage()?.getItem(KEY + workId) ?? "[]");
    return Array.isArray(found) ? found.filter((item): item is WordImport => Array.isArray(item?.comments) && Array.isArray(item?.unread)) : [];
  } catch {
    return [];
  }
}

function write(workId: string, imports: WordImport[]): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(KEY + workId, JSON.stringify(imports));
    window.dispatchEvent(new Event(WORD_COMMENTS_CHANGED));
    return true;
  } catch {
    return false;
  }
}

/** The ids of the blocks an import added at the end. Empty when they cannot be told apart one to one. */
export function insertedNodeIds(before: PmNode, after: PmNode, count: number): (string | null)[] {
  const first = after.childCount - count;
  // The one empty paragraph of a new work is replaced, anything else stays before the import.
  if (first !== 0 && first !== before.childCount) return [];
  return Array.from({ length: count }, (_, index) => (after.child(first + index).attrs[NODE_ID_ATTRIBUTE] as string | undefined) ?? null);
}

/** False only when there was something to keep and the browser kept nothing. The same import replaces itself. */
export function saveWordComments(workId: string, preview: ImportPreview, nodeIds: readonly (string | null)[]): boolean {
  const { importId, fileName, comments = [], commentsUnread = [] } = preview;
  if (!comments.length && !commentsUnread.length) return true;
  return write(workId, [...readWordComments(workId).filter((item) => item.importId !== importId), {
    importId, fileName, unread: commentsUnread, blockIds: nodeIds.filter((id): id is string => id !== null),
    comments: comments.map(({ block, quote, text, shortened }, index) => ({
      id: `${importId}:${index}`, nodeId: block === null ? null : nodeIds[block] ?? null, quote, text, shortened, done: false,
    })),
  }]);
}

export const setWordCommentDone = (workId: string, id: string, done: boolean): boolean => write(workId, readWordComments(workId)
  .map((item) => ({ ...item, comments: item.comments.map((comment) => (comment.id === id ? { ...comment, done } : comment)) })));

type Found = { commentId: string; nodeId: string | null };

/** For an import none of whose blocks is left (cut and paste gives them new ids): where its quotes are now,
 *  outside the blocks of another import. Null while one of its blocks is still there, at any depth. */
function movedQuotes(doc: PmNode, imports: WordImport[]): (item: WordImport) => Found[] | null {
  const ids = new Set<unknown>();
  doc.descendants((node) => { ids.add(node.attrs[NODE_ID_ATTRIBUTE]); });
  return (item) => {
    if (!item.blockIds?.length || item.blockIds.some((id) => ids.has(id))) return null;
    const taken = new Set<unknown>(imports.flatMap((other) => (other === item ? [] : other.blockIds ?? [])));
    const found: Found[] = [];
    doc.descendants((node) => {
      if (taken.has(node.attrs[NODE_ID_ATTRIBUTE])) return false;
      if (!node.isTextblock) return true;
      const text = node.textBetween(0, node.content.size, "", " ");
      for (const { id, quote } of item.comments) {
        if (quote && !found.some(({ commentId }) => commentId === id) && text.includes(quote)) {
          found.push({ commentId: id, nodeId: (node.attrs[NODE_ID_ATTRIBUTE] as string | undefined) ?? null });
        }
      }
      return false;
    });
    return found;
  };
}

/** The imports still in the text: one of its blocks or one of its quotes is there. An undone import is
 *  hidden, not erased: redo brings it back. */
export function presentWordImports(doc: PmNode, imports: WordImport[]): WordImport[] {
  const moved = movedQuotes(doc, imports);
  return imports.filter((item) => moved(item)?.length !== 0);
}

/** Keeps the new places of a moved import, so that editing the quoted text does not lose it. The old ids
 *  stay for undo. */
export function relinkWordImports(workId: string, doc: PmNode): void {
  const imports = readWordComments(workId);
  if (!imports.length) return;
  const moved = movedQuotes(doc, imports);
  let changed = false;
  const next = imports.map((item) => {
    const found = (moved(item) ?? []).filter(({ nodeId }) => nodeId !== null);
    if (!found.length) return item;
    changed = true;
    return {
      ...item, blockIds: [...new Set([...item.blockIds!, ...found.map(({ nodeId }) => nodeId!)])],
      comments: item.comments.map((comment) => ({ ...comment, nodeId: found.find(({ commentId }) => commentId === comment.id)?.nodeId ?? comment.nodeId })),
    };
  });
  if (changed) write(workId, next);
}

/** Where the comment points now: its quote in its block, else that block's start, else the quote anywhere. */
export function wordCommentRange(doc: PmNode, { nodeId, quote }: Pick<WordComment, "nodeId" | "quote">): { from: number; to: number } | null {
  let scope: { node: PmNode; start: number } | null = null;
  doc.descendants((node, pos) => {
    if (!scope && nodeId && node.attrs[NODE_ID_ATTRIBUTE] === nodeId) scope = { node, start: pos };
    return !scope;
  });
  const within = scope as { node: PmNode; start: number } | null;
  let found: { from: number; to: number } | null = null;
  if (quote) doc.descendants((node, pos) => {
    if (found || !node.isTextblock) return !found;
    if (within && (pos < within.start || pos >= within.start + within.node.nodeSize)) return false;
    const at = node.textBetween(0, node.content.size, "", " ").indexOf(quote);
    if (at >= 0) found = { from: pos + 1 + at, to: pos + 1 + at + quote.length };
    return false;
  });
  if (found) return found;
  return within ? { from: within.start + 1, to: within.start + 1 } : null;
}

/** Keeps imports tied to their blocks while the editor is open, whether or not the comments are on screen. */
export function followWordImports(workId: string, editor: Editor): () => void {
  const relink = () => relinkWordImports(workId, editor.state.doc);
  relink();
  // After the turn: an import saves its new blocks only after the update that inserts them.
  const later = () => queueMicrotask(() => { if (!editor.isDestroyed) relink(); });
  editor.on("update", later);
  return () => { editor.off("update", later); };
}
