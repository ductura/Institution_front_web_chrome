// ED-POB-77: the ring of a block, opened from its handle or with Ctrl+Alt+Enter. A block of text takes the text's
// tools first; every block takes only what works on it. Each is one command the right-click menu or "Uredi" has too.
import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { RingItem } from "@ductura/ui";

import { duplicateBlocksInEditor, moveParagraphInEditor, removeBlocksInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { captionHr } from "../caption/messages.hr";
import { askToConvert } from "../convert/ask-to-convert";
import { convertHr } from "../convert/messages.hr";
import { imageHostHr } from "../image/messages.hr";
import { runBlockAction } from "../selection-bubble/block-menu";
import { opensObject } from "../selection-bubble/object-at-menu";
import { ringHr as t } from "./messages.hr";
import { applyTool, ringTools, type RingTools, type RingWork } from "./ring-tools";

export const BLOCK_RING_EVENT = "ductura:block-ring";
/** `pos`: the block; `x`, `y`: where the dot stands, in the window; `keyboard`: the ring takes the focus. */
export type BlockRingRequest = { readonly pos: number; readonly x: number; readonly y: number; readonly keyboard: boolean };

export const BLOCK_TOOL_IDS = ["caption", "placement", "replace", "open", "to-text", "block-up", "block-down", "block-duplicate", "block-remove"] as const;

/**
 * Picks the block at `pos` for its ring: a selection over its text, or the block itself. A selection that already
 * runs over several blocks, this one among them, stays as it is.
 */
export function selectBlock(editor: Editor, pos: number): boolean {
  const { doc, selection } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return false;
  const { from, to, empty, $from, $to } = selection;
  if (!empty && !$from.sameParent($to) && from < pos + node.nodeSize && to > pos) return true;
  const next = node.isTextblock ? TextSelection.create(doc, pos + 1, pos + node.nodeSize - 1)
    : NodeSelection.isSelectable(node) ? NodeSelection.create(doc, pos) : null;
  if (!next) return false;
  editor.view.dispatch(editor.state.tr.setSelection(next).setMeta("addToHistory", false));
  return true;
}

const tool = (id: (typeof BLOCK_TOOL_IDS)[number], label: string): RingItem => ({ id, label, sample: { text: label, style: { fontSize: 19 } } });

function ownTools(editor: Editor, pos: number): RingItem[] {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return [];
  switch (node.type.name) {
    case "table": return [tool("caption", captionHr.open), tool("to-text", convertHr.tableToText)];
    case "image": return [tool("caption", captionHr.open), tool("placement", imageHostHr.placement),
      ...(node.attrs.attachmentId ? [tool("replace", imageHostHr.replace)] : [])];
    case "formula": case "footnote": return opensObject(editor, { pos, node }) ? [tool("open", t.openObject)] : [];
    case "box": return [tool("to-text", t.boxToText)];
    default: return [];
  }
}

/** The tools for the picked block or blocks; null when the work cannot be written in or nothing is picked. */
export function blockTools(editor: Editor, work: RingWork, pos: number): RingTools | null {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const { doc, selection } = editor.state;
  const node = doc.nodeAt(pos);
  if (!node) return null;
  const picked = selection instanceof NodeSelection ? selection.from === pos : selection.from < pos + node.nodeSize && selection.to > pos;
  // An empty line has its own ring (what it can become).
  const text = ringTools(editor, work);
  if (node.isTextblock && node.content.size === 0) return text;
  if (!picked) return null;
  const $pos = doc.resolve(pos);
  // Several picked blocks move together, and a tool of one kind of block is not for them.
  const { $from, $to } = selection;
  const several = !selection.empty && !(selection instanceof NodeSelection) && !$from.sameParent($to);
  const first = several ? $from.index(0) : $pos.index(0);
  const last = several ? $to.index(0) : first;
  const move = $pos.depth === 0 ? [
    ...(first > 0 ? [tool("block-up", t.blockUp)] : []),
    ...(last < doc.childCount - 1 ? [tool("block-down", t.blockDown)] : []),
  ] : [];
  // A footnote is a mark in a line, not a block: it is opened or taken out.
  const blockOnly = node.isInline ? [] : [...move, tool("block-duplicate", t.duplicate)];
  const items = [...(text?.items.filter((item) => item.id !== "table-grid") ?? []), ...(several ? [] : ownTools(editor, pos)), ...blockOnly, tool("block-remove", node.isInline ? t.removeNote : t.removeBlock)];
  const range = text?.range ?? { from: pos, to: pos + node.nodeSize };
  return { range, items, block: true };
}

/** Does the chosen tool of a block's ring: one command, one step of undo. False when the block no longer takes it. */
export function applyBlockTool(editor: Editor, work: RingWork, pos: number, opened: RingTools, item: RingItem): boolean {
  const now = blockTools(editor, work, pos);
  if (!now || now.range.from !== opened.range.from || now.range.to !== opened.range.to) return false;
  if (!now.items.flatMap((one) => one.items ?? [one]).some((one) => one.id === item.id)) return false;
  const node = editor.state.doc.nodeAt(pos)!;
  switch (item.id) {
    case "block-up": return moveParagraphInEditor(editor, "up");
    case "block-down": return moveParagraphInEditor(editor, "down");
    case "block-duplicate": return duplicateBlocksInEditor(editor);
    case "block-remove": {
      const before = editor.state.doc;
      // A footnote stands inside a line: only it goes, never the paragraph around it.
      if (node.isInline) editor.view.dispatch(editor.state.tr.delete(pos, pos + node.nodeSize));
      else if (!removeBlocksInEditor(editor)) return false;
      if (editor.state.doc === before) return false;
      editor.view.focus();
      return true;
    }
    case "caption": case "placement": case "replace": return runBlockAction(editor, item.id, pos, null);
    case "open": opensObject(editor, { pos, node })?.(); return true;
    case "to-text": askToConvert(editor, "paragraph"); return true;
    default: return applyTool(editor, work, opened.range, item);
  }
}
