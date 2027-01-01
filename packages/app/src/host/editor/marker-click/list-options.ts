// ED-POB-97: the marker style and the start number of a list. Both are fields of the v5 list item, so they are offered
// only on a v5 work. The style goes on every item of the same list and level; the start number on the one item.
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";

import { MAX_LIST_START } from "../../../../../editor-core/src/document/document/schema";
import { isListMarker } from "../../../../../editor-core/src/document/document/section-v5";
import { separateBreak } from "../../../../../editor-core/src/editor/text-block";

export type ListItemAt = { pos: number; node: PMNode };

const isItem = (node: PMNode) => node.type.name === "orderedItem" || node.type.name === "bulletItem";
const levelOf = (node: PMNode) => (node.attrs.level as number | null) ?? 0;

/** The list item the caret is in, and the items of its list: same kind and level, deeper ones are stepped over. */
export function listAt(editor: Editor): { own: ListItemAt; run: ListItemAt[] } | null {
  const { $from } = editor.state.selection;
  if ($from.depth === 0 || !isItem($from.parent)) return null;
  const parent = $from.node($from.depth - 1);
  const index = $from.index($from.depth - 1);
  const starts: number[] = [];
  parent.forEach((_node, offset) => starts.push($from.start($from.depth - 1) + offset));
  const own = { pos: starts[index]!, node: $from.parent };
  const run = [own];
  for (const step of [-1, 1]) {
    for (let i = index + step; i >= 0 && i < parent.childCount; i += step) {
      const node = parent.child(i);
      if (!isItem(node) || levelOf(node) < levelOf(own.node)) break;
      if (levelOf(node) > levelOf(own.node)) continue;
      if (node.type !== own.node.type) break;
      run.push({ pos: starts[i]!, node });
    }
  }
  return { own, run };
}

function write(editor: Editor, items: ListItemAt[], attrs: Record<string, unknown>) {
  editor.commands.command(({ tr, dispatch }) => {
    if (dispatch) {
      for (const { pos, node } of items) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
      if (tr.docChanged) separateBreak(tr);
    }
    return true;
  });
}

export function setListStyle(editor: Editor, listStyle: string | null) {
  const list = listAt(editor);
  // A preset replaces the student's own sign, which would otherwise hide it.
  if (list) write(editor, list.run, list.own.node.type.name === "bulletItem" ? { listStyle, marker: null } : { listStyle });
}

/** The typed sign, null for an empty field, or undefined when it is not one visible character. */
export function parseSign(value: string): string | null | undefined {
  const sign = value.trim();
  return sign === "" ? null : isListMarker(sign) ? sign : undefined;
}

export function setListSign(editor: Editor, marker: string | null) {
  const list = listAt(editor);
  if (list && list.own.node.type.name === "bulletItem") write(editor, list.run, { marker });
}

/** The typed number, null for an empty field, or undefined when it is not a number a list can start at. */
export function parseStart(value: string): number | null | undefined {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= MAX_LIST_START ? number : undefined;
}

export function setListStart(editor: Editor, start: number | null) {
  const list = listAt(editor);
  if (list && list.own.node.type.name === "orderedItem") write(editor, [list.own], { start });
}
