/**
 * Comments next to a paragraph, shown in the editor (F-9 step 1, BACKEND 4.11).
 *
 * A comment is a separate record with an anchor, never a mark in the
 * document: the server returns the anchor as the teacher saved it and the
 * client resolves it here against the text it holds. Only an `exact` or
 * `moved` resolution gives a place in the text; `ambiguous` and `missing`
 * give none, so a comment is never shown at the wrong place (attack 7).
 * The highlight is a decoration: it changes neither the document nor the
 * journal.
 */

import { isHistoryTransaction } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { resolveCommentAnchor, type TextAnchor } from "../document/collaboration";

import { isStoredLoad } from "./identity";
import { NODE_ID_ATTRIBUTE } from "./interop";

export type CommentRange = { readonly from: number; readonly to: number };

/** Document position of a text offset inside a textblock, or null. */
function positionOf(block: PmNode, blockPos: number, offset: number, atEnd: boolean): number | null {
  let text = 0;
  let found: number | null = null;
  block.forEach((child, childOffset) => {
    if (found !== null) return;
    // A leaf such as a line break counts with its leaf text, as in textContent.
    const length = child.isText ? child.text!.length : child.textContent.length;
    // An end offset belongs to the text node it closes, a start to the one it opens.
    if (child.isText && offset >= text && (atEnd ? offset <= text + length : offset < text + length)) {
      found = blockPos + 1 + childOffset + (offset - text);
    }
    text += length;
  });
  return found;
}

type IndexedBlock = { node: PmNode; position: number };

// ProseMirror documents are immutable. Both the list and the inline marks
// reuse this index until a transaction creates a new document.
const blocksByDocument = new WeakMap<PmNode, Map<string, IndexedBlock[]>>();

function indexedBlocks(doc: PmNode): Map<string, IndexedBlock[]> {
  const cached = blocksByDocument.get(doc);
  if (cached) return cached;
  const blocks = new Map<string, IndexedBlock[]>();
  doc.descendants((node, position) => {
    if (!node.isTextblock) return true;
    const id = node.attrs[NODE_ID_ATTRIBUTE];
    if (typeof id === "string") {
      const entry = { node, position };
      const matches = blocks.get(id);
      if (matches) matches.push(entry);
      else blocks.set(id, [entry]);
    }
    return false;
  });
  blocksByDocument.set(doc, blocks);
  return blocks;
}

// Only track comments already located in this editor. Re-reading the same
// comment can create a new anchor object. Do not retain earlier documents.
type Tracked = { anchor: TextAnchor } & ({ range: CommentRange } | { range: null; gap: CommentRange });
const tracked = new WeakMap<PmNode, Map<string, Tracked>>();

// Keep both edges of a replacement: on undo its start maps to the start
// of the restored sentence with either association.
function afterRemoval(tr: Transaction, anchor: TextAnchor, gap: CommentRange): Tracked {
  if (gap.to > gap.from) {
    const restored = snapshotRange(tr.doc, anchor, !isHistoryTransaction(tr));
    if (restored && restored.from >= gap.from && restored.to <= gap.to) return { anchor, range: restored };
  }
  return { anchor, range: null, gap };
}

function trackTransaction(tr: Transaction) {
  if (!tr.docChanged) return;
  const previous = tracked.get(tr.before);
  const next = new Map<string, Tracked>();
  tracked.set(tr.doc, next);
  if (!previous || isStoredLoad(tr)) return;
  for (const [key, item] of previous) {
    const { anchor, range } = item;
    if (!range) {
      // An undo or a restored passage may reintroduce the quote. Require
      // the new range inside the insertion, never in the surviving copy.
      const from = tr.mapping.map(item.gap.from, -1);
      const to = tr.mapping.map(item.gap.to, 1);
      next.set(key, afterRemoval(tr, anchor, { from, to }));
      continue;
    }
    const from = tr.mapping.mapResult(range.from, 1);
    const to = tr.mapping.mapResult(range.to, -1);
    // A block move can delete and reinsert the paragraph. Resolve it by
    // identity as before. Only a deletion within the same block is proof.
    const start = tr.doc.resolve(from.pos);
    if (start.parent.attrs[NODE_ID_ATTRIBUTE] !== anchor.nodeId) continue;
    if (from.deleted && to.deleted) {
      // Deleting across both endpoints maps them in reverse order when
      // typing over a selection. The replacement, if any, lies between them.
      const gap = { from: Math.min(from.pos, to.pos), to: Math.max(from.pos, to.pos) };
      next.set(key, afterRemoval(tr, anchor, gap));
    } else if (!from.deleted && !to.deleted && from.pos < to.pos &&
        start.sameParent(tr.doc.resolve(to.pos)) && tr.doc.textBetween(from.pos, to.pos) === anchor.quote) {
      next.set(key, { anchor, range: { from: from.pos, to: to.pos } });
    }
  }
}

/** Where the anchor lies in `doc`, or null when it cannot be placed reliably. */
export function anchorRange(doc: PmNode, anchor: TextAnchor): CommentRange | null {
  const records = tracked.get(doc);
  if (!records) return snapshotRange(doc, anchor);
  // A copied block may briefly share its id until the identity plugin runs.
  if (indexedBlocks(doc).get(anchor.nodeId)?.length !== 1) return null;
  const key = JSON.stringify([anchor.nodeId, anchor.startHint, anchor.endHint, anchor.quote, anchor.prefix, anchor.suffix]);
  const mapped = records.get(key);
  if (mapped) return mapped.range;
  const range = snapshotRange(doc, anchor);
  if (range) records.set(key, { anchor, range });
  return range;
}

function snapshotRange(doc: PmNode, anchor: TextAnchor, exactOnly = false): CommentRange | null {
  const blocks = indexedBlocks(doc).get(anchor.nodeId);
  if (blocks?.length !== 1) return null;
  const { node, position } = blocks[0]!;
  const resolved = resolveCommentAnchor(anchor, anchor.nodeId, node.textContent);
  if (resolved.status !== "exact" && (exactOnly || resolved.status !== "moved")) return null;
  const from = positionOf(node, position, resolved.start, false);
  const to = positionOf(node, position, resolved.end, true);
  return from !== null && to !== null && from < to ? { from, to } : null;
}

/**
 * Places a list of items again only when the document or the list changed.
 * The editor asks on every transaction, a cursor move included; the document
 * of an unchanged text is the same object, so the last places are returned.
 */
export function createAnchorPlacer<T>(anchorOf: (item: T) => TextAnchor | null) {
  let last: { doc: PmNode; items: readonly T[]; ranges: readonly (CommentRange | null)[] } | null = null;
  return (doc: PmNode, items: readonly T[]): readonly (CommentRange | null)[] => {
    if (last && last.doc === doc && last.items === items) return last.ranges;
    const ranges = items.map((item) => {
      const anchor = anchorOf(item);
      return anchor ? anchorRange(doc, anchor) : null;
    });
    last = { doc, items, ranges };
    return ranges;
  };
}

export const commentHighlightKey = new PluginKey<DecorationSet>("commentHighlight");

/** Marks the placed comments. A transaction with this key's meta replaces the ranges. */
export function commentHighlightPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: commentHighlightKey,
    state: {
      init: (_, state) => {
        tracked.set(state.doc, new Map());
        return DecorationSet.empty;
      },
      apply(tr, set) {
        trackTransaction(tr);
        const ranges = tr.getMeta(commentHighlightKey) as readonly CommentRange[] | undefined;
        if (ranges === undefined) return set.map(tr.mapping, tr.doc);
        return DecorationSet.create(
          tr.doc,
          ranges.map((r) => Decoration.inline(r.from, r.to, { class: "comment-mark" })),
        );
      },
    },
    props: {
      decorations: (state: EditorState) => commentHighlightKey.getState(state),
    },
  });
}
