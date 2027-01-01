// ED-POB-169: the mentor's comments from an imported Word file, as tasks for the student. No route keeps them, so they
// live in this browser only (src/client/device-forget.ts clears them at sign-out). Never part of the text or a submission.
import { Fragment, type Node as PmNode } from "@tiptap/pm/model";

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

/** The imports still in the text: one of its blocks is there, or one of its quotes (cut and paste gives the
 *  blocks new ids) outside the blocks of another import. An undone import is hidden, not erased: redo brings it back. */
export function presentWordImports(doc: PmNode, imports: WordImport[]): WordImport[] {
  const blocks: { id: unknown; node: PmNode }[] = [];
  doc.forEach((node) => { blocks.push({ id: node.attrs[NODE_ID_ATTRIBUTE], node }); });
  const ids = new Set(blocks.map(({ id }) => id));
  const here = ({ blockIds }: WordImport) => blockIds?.some((id) => ids.has(id));
  return imports.filter((item) => {
    if (!item.blockIds?.length || here(item)) return true;
    const taken = new Set<unknown>(imports.flatMap((other) => (other !== item && other.blockIds?.length ? other.blockIds : [])));
    const rest = doc.copy(Fragment.fromArray(blocks.filter(({ id }) => !taken.has(id)).map(({ node }) => node)));
    return item.comments.some(({ quote }) => quote && wordCommentRange(rest, { nodeId: null, quote }));
  });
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
