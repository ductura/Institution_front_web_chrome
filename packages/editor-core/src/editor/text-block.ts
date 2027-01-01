/**
 * What the flat text blocks of E1 (#823) share: the bullet item
 * (`bullet-item.ts`) and the quote (`quote.ts`). Each is a text block of the
 * same level as a paragraph, never a wrapper, so Enter, Backspace and the
 * typed marker work the same way for both; only the type differs.
 */

import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { NodeType } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";

import { NODE_ID_ATTRIBUTE } from "./interop";

const breakKey = new PluginKey<null>("writingBreak");

/** A structural Enter or level change must not undo the words typed just before or after it.
 * The closing transaction carries no steps and leaves the document intact. */
export function breakHistory(): Plugin<null> {
  return new Plugin({
    key: breakKey,
    appendTransaction(transactions, _old, state) {
      return transactions.some((tr) => tr.docChanged && tr.getMeta(breakKey))
        ? closeHistory(state.tr)
        : null;
    },
  });
}

export function separateBreak(tr: Transaction) {
  closeHistory(tr).setMeta(breakKey, true);
}

/**
 * Enter in one of the versions of a paragraph (`variantGroup`): only the block that keeps the text before the caret, or
 * all of it when Enter is pressed before its first letter, stays a version. The new block is ordinary text. As a
 * version it would be deleted, with what the author wrote on in it, once another version is kept.
 */
function variantEnter(editor: Editor): boolean {
  const { $from, $to } = editor.state.selection;
  const { type, attrs } = $from.parent;
  if ($from.depth !== 1 || !$from.sameParent($to) || typeof attrs.variantGroup !== "string") return false;
  const marks = editor.state.storedMarks ?? $from.marks();
  return editor.commands.command(({ tr, dispatch }) => {
    if (!dispatch) return true;
    tr.deleteSelection();
    const at = tr.selection.$from;
    const plain = { ...attrs, nodeId: null, variantGroup: null };
    if (at.parentOffset === 0 && at.parent.content.size) tr.insert(at.before(), type.create(plain));
    else tr.split(at.pos, 1, [{ type, attrs: plain }]);
    tr.ensureMarks(marks).scrollIntoView();
    separateBreak(tr);
    return true;
  });
}

/** Top-level paragraphs, headings and the middle of a flat item. Selection,
 * composition, code, nested content and atoms keep their own key handling. */
export function writingEnter(editor: Editor): boolean {
  const { $from, empty } = editor.state.selection;
  const { parent } = $from;
  if (!editor.isEditable || editor.view.composing) return false;
  if (variantEnter(editor)) return true;
  if (!empty || $from.depth !== 1) return false;
  const heading = parent.type.name === "heading";
  if (!heading && parent.type.name !== "paragraph") {
    if (!["bulletItem", "orderedItem", "quote"].includes(parent.type.name)) return false;
    if ($from.parentOffset === 0 || $from.parentOffset === parent.content.size) return false;
  }
  return editor.commands.command(({ tr, commands }) => {
    const endOfHeading = heading && $from.parentOffset === parent.content.size;
    const changed = heading && !parent.content.size
      ? commands.setNode("paragraph")
      : commands.splitBlock({ keepMarks: !endOfHeading });
    if (changed) {
      if (endOfHeading) tr.setStoredMarks([]);
      // One section starts at one heading (§2.22): the second part of a split one does not start it again.
      const { $from: after } = tr.selection;
      if (heading && !endOfHeading && $from.parentOffset > 0 && after.parent.attrs.section) tr.setNodeAttribute(after.before(), "section", null);
      separateBreak(tr);
    }
    return changed;
  });
}

/** Continue the item or quote at either edge. A split at the start must
 * leave the old text in its original block instead of demoting the first
 * half to a paragraph. A nested item preserves its level, never its id. */
export function textBlockEnter(editor: Editor, type: string): boolean {
  const { state } = editor;
  const { $from, empty } = state.selection;
  const { parent } = $from;
  if (!editor.isEditable || editor.view.composing || !empty || parent.type.name !== type) return false;
  if ($from.parentOffset !== 0 && $from.parentOffset !== parent.content.size) return false;
  const marks = state.storedMarks ?? $from.marks();
  return editor.commands.command(({ tr, dispatch, commands }) => {
    if (!parent.content.size) {
      const changed = commands.setNode("paragraph");
      if (changed) separateBreak(tr);
      return changed;
    }
    if (dispatch) {
      // A new item follows the same style, without restarting the list.
      const attrs = {
        ...(parent.attrs.level === undefined ? {} : { level: parent.attrs.level, listStyle: parent.attrs.listStyle }),
        // The item's own sign goes on like its style (§2.19); a new checkbox is empty (§2.20).
        ...(parent.attrs.marker == null ? {} : { marker: parent.attrs.marker }),
        ...(parent.attrs.checked == null ? {} : { checked: false }),
        // Paragraph formatting (§2.18) goes on with the next line, as in Word.
        ...(parent.attrs.layout == null ? {} : { layout: parent.attrs.layout }),
      };
      if ($from.parentOffset === 0) tr.insert($from.before(), parent.type.create(attrs));
      else tr.split($from.pos, 1, [{ type: parent.type, attrs }]);
      tr.ensureMarks(marks).scrollIntoView();
      separateBreak(tr);
    }
    return true;
  });
}

/**
 * Backspace at the start of a block of `type`: it becomes a paragraph and
 * keeps its text. Only the next Backspace joins it with the block before.
 */
export function textBlockBackspace(editor: Editor, type: string): boolean {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.parent.type.name !== type || $from.parentOffset !== 0) return false;
  return editor.commands.setNode("paragraph");
}

type Marker = { from: number; to: number; text: string };

/**
 * Removes a typed marker in a transaction of its own, right after the change
 * of type. In one transaction a block whose only text is the marker would
 * have no text left and a new wrapper, so identity.ts (rule 1) would take it
 * for a new block and give it a new id. Apart, the change of type keeps the
 * id because the text is still there, and the removal keeps it because the
 * wrapper is. Removes nothing unless the marker is still there.
 */
export function markerRemoval(key: PluginKey<null>): Plugin<null> {
  return new Plugin({
    key,
    appendTransaction(transactions, _old, state) {
      const marker = transactions.map((tr) => tr.getMeta(key) as Marker | undefined).find(Boolean);
      if (!marker || marker.to > state.doc.content.size || state.doc.textBetween(marker.from, marker.to) !== marker.text) {
        return null;
      }
      return state.tr.delete(marker.from, marker.to);
    },
  });
}

/**
 * An input rule's change: makes the block of the marker `from..to` a block of
 * `type` that keeps its id (a change of type is not a new block), and leaves
 * the marker to the `markerRemoval` plugin of `key`. False when the block has
 * that type already or cannot take it.
 */
export function markerToBlock(tr: Transaction, from: number, to: number, type: NodeType, key: PluginKey<null>): boolean {
  const $start = tr.doc.resolve(from);
  const block = $start.parent;
  if (block.type === type || !$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) {
    return false;
  }
  const marker: Marker = { from, to, text: tr.doc.textBetween(from, to) };
  tr.setBlockType(from, from, type, { [NODE_ID_ATTRIBUTE]: block.attrs[NODE_ID_ATTRIBUTE] }).setMeta(key, marker);
  return true;
}
