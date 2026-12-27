// ED-POB-135: order complete text blocks, never their plain-text copies.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { AllSelection, TextSelection, type EditorState } from "@tiptap/pm/state";

import { asMovedText, type MovedSpan } from "../editor/moved-text";
import { listLevelOf } from "../lists/numbering";

type Group = { from: number; to: number; nodes: PmNode[]; text: string };
const item = (node: PmNode) => node.type.name === "bulletItem" || node.type.name === "orderedItem";

/** A parent and its selected descendants travel together. Never take a child outside the selection. */
function groups({ selection, doc }: EditorState): Group[] {
  if (selection.empty || !(selection instanceof TextSelection || selection instanceof AllSelection)) return [];
  const { $from, $to } = selection;
  if ($from.depth > 1 || $to.depth > 1) return [];
  const first = $from.index(0);
  const end = $to.index(0) + ($to.depth === 1 && $to.parentOffset > 0 ? 1 : 0);
  if (end - first < 2) return [];
  const root = doc.child(first);
  const list = item(root);
  if (!list && root.type.name !== "paragraph") return [];
  const level = listLevelOf(root.attrs.level);
  const result: Group[] = [];
  let pos = $from.depth ? $from.before(1) : $from.pos;
  for (let i = first; i < end; i++) {
    const node = doc.child(i);
    const depth = listLevelOf(node.attrs.level);
    if (node.attrs.variantGroup || (list && (!item(node) || depth < level))) return [];
    if (!list || depth === level) {
      if (node.type !== root.type) return [];
      result.push({ from: pos, to: pos, nodes: [], text: node.textContent.trim() });
    }
    const group = result[result.length - 1]!;
    group.nodes.push(node);
    pos += node.nodeSize;
    group.to = pos;
  }
  const next = doc.maybeChild(end);
  if (list && next && item(next) && listLevelOf(next.attrs.level) > level) return [];
  return result;
}

export function canSortBlocks(state: EditorState): boolean {
  return groups(state).length > 1;
}

const alphabet = new Intl.Collator("hr", { numeric: true });

function dateKey(text: string): number | null {
  const match = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\.?$/u.exec(text);
  if (!match) return null;
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year && day && day <= (days[month - 1] ?? 0) ? year * 10000 + month * 100 + day : null;
}

// Decimal comma and grouped thousands. Compare digits directly, even beyond safe integers.
function numberKey(text: string) {
  const match = /^([+−-]?)(\d+|\d{1,3}([. \u00a0\u202f])\d{3}(?:\3\d{3})*)(?:,(\d+))?$/u.exec(text);
  if (!match) return null;
  const whole = match[2]!.replace(/\D/gu, "").replace(/^0+/u, "");
  const fraction = (match[4] ?? "").replace(/0+$/u, "");
  const negative = !!(whole || fraction) && (match[1] === "-" || match[1] === "−");
  return { whole, fraction, negative };
}

const digits = (a: string, b: string) => a === b ? 0 : a < b ? -1 : 1;

function ordered(selected: Group[], descending: boolean): Group[] {
  const keys = selected.map((group) => ({ group, date: dateKey(group.text), number: numberKey(group.text) }));
  const dates = keys.every(({ group, date }) => !group.text || date !== null);
  const numbers = keys.every(({ group, number }) => !group.text || number !== null);
  const direction = descending ? -1 : 1;
  keys.sort((a, b) => {
    if (!a.group.text || !b.group.text) return Number(!a.group.text) - Number(!b.group.text);
    if (dates) return direction * (a.date! - b.date!);
    if (numbers) {
      const x = a.number!, y = b.number!;
      if (x.negative !== y.negative) return x.negative ? -direction : direction;
      return direction * (x.negative ? -1 : 1) * (x.whole.length - y.whole.length ||
        digits(x.whole, y.whole) || digits(x.fraction, y.fraction));
    }
    return direction * alphabet.compare(a.group.text, b.group.text);
  });
  return keys.map(({ group }) => group);
}

/** One closed replacement. A transaction filter can refuse the entire sort, never just the insertion. */
export function sortBlocks(editor: Editor, descending: boolean): boolean {
  if (editor.view.isDestroyed || !editor.isEditable) return false;
  const { state } = editor;
  const selected = groups(state);
  if (selected.length < 2) return false;
  const sorted = ordered(selected, descending);
  if (selected.every((group, i) => group === sorted[i])) return false;

  const start = selected[0]!.from;
  const end = selected[selected.length - 1]!.to;
  const nodes: PmNode[] = [];
  const spans: MovedSpan[] = [];
  let at = start;
  for (const group of sorted) {
    let from = group.from;
    for (const node of group.nodes) {
      nodes.push(node);
      spans.push({ from, to: from + node.nodeSize, at });
      from += node.nodeSize;
      at += node.nodeSize;
    }
  }
  const tr = closeHistory(state.tr.replaceWith(start, end, nodes));
  const left = start + 1, right = end - 1;
  const backward = state.selection.anchor > state.selection.head;
  tr.setSelection(TextSelection.create(tr.doc, backward ? right : left, backward ? left : right));
  editor.view.dispatch(asMovedText(tr, spans).scrollIntoView());
  if (editor.state.doc === state.doc) return false;
  // Typing over the still-selected range is a separate undo step, even immediately after sorting.
  if (!editor.isDestroyed) editor.view.dispatch(closeHistory(editor.state.tr));
  return true;
}
