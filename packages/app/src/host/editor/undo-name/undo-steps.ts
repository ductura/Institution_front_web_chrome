// ED-POB-14: what the next "Poništi" takes back. The undo history of ProseMirror keeps no names, so this listens to
// the editor's transactions and keeps one name per step, by the depth of the history. It never changes the document,
// the history or the record of the work. A step it cannot name for certain has no name, and the button then keeps its
// general sentence.
import type { Editor } from "@tiptap/core";
import { isHistoryTransaction, redoDepth, undoDepth } from "@tiptap/pm/history";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step } from "@tiptap/pm/transform";

import { JOINS_UNDO_STEP } from "@/components/editor/isolated-edit";
import { isAppChange } from "@/components/editor/origin/origin-tracker";

import { isFindReplaceTransaction } from "../../../../../editor-core/src/editor/source";

/** What an offer after a paste does to the pasted text and leaves in the work. */
export type PasteOffer = "quotes" | "lines" | "citation";
export type UndoName = PasteOffer | `paste+${PasteOffer}` | "paste" | "stash" | "note" | "cut" | "drop" | "replace" | "text" | "delete" | "format";

type Steps = {
  /** One name per step, the oldest first; those above `depth` wait for redo. */
  names: (UndoName | null)[];
  depth: number;
  /** The time of the last paste's transaction, while that paste is the last change. */
  pasteTime: number | null;
};

const OFFERS: ReadonlySet<string> = new Set<PasteOffer>(["quotes", "lines", "citation"]);
const LOOK_MARKS: ReadonlySet<string> = new Set(["bold", "italic", "underline", "underlineStyle", "strike", "sub", "sup", "highlight", "textColor", "smallCaps", "letterSpacing"]);
const tracked = new WeakMap<Editor, Steps>();
const named = new WeakMap<Transaction, UndoName>();

/** Gives the change its own name; returns `tr`. */
export function nameUndo(tr: Transaction, name: UndoName): Transaction {
  named.set(tr, name);
  return tr;
}

/** Starts the names of this editor's steps; once per editor, so every part that needs them may call it. */
export function trackUndoSteps(editor: Editor): void {
  if (tracked.has(editor)) return;
  const depth = undoDepth(editor.state);
  const steps: Steps = { names: new Array<null>(depth).fill(null), depth, pasteTime: null };
  tracked.set(editor, steps);
  editor.on("transaction", ({ transaction, appendedTransactions }) => note(steps, editor, [transaction, ...appendedTransactions]));
}

/** What the next undo takes back; null when there is nothing or the step has no sure name. */
export function undoNameOf(editor: Editor | null): UndoName | null {
  if (!editor || editor.isDestroyed) return null;
  const steps = tracked.get(editor);
  return steps?.names[steps.depth - 1] ?? null;
}

/**
 * The change an offer makes to the text just pasted, in the same undo step as the paste: one undo gives back the text
 * from before both. The history joins changes that are close in time, so the change takes the paste's time. When the
 * paste is no longer the last change, it stays a step of its own.
 */
export function withPaste(editor: Editor, tr: Transaction, offer: PasteOffer): Transaction {
  const time = tracked.get(editor)?.pasteTime ?? null;
  return nameUndo(time === null ? tr : tr.setTime(time).setMeta(JOINS_UNDO_STEP, true), offer);
}

function note(steps: Steps, editor: Editor, all: readonly Transaction[]): void {
  const depth = undoDepth(editor.state);
  const was = steps.depth;
  const changed = all.some((tr) => tr.docChanged);
  steps.depth = depth;
  if (changed || depth !== was) steps.pasteTime = null;
  if (all.some((tr) => isHistoryTransaction(tr))) return;
  const change = all.find((tr) => tr.docChanged && tr.getMeta("addToHistory") !== false);
  if (change === undefined) {
    // A fresh history (another work in the same editor), or steps lost to a change from elsewhere.
    if (depth !== was || (depth === 0 && redoDepth(editor.state) === 0)) steps.names = new Array<null>(depth).fill(null);
    return;
  }
  const name = nameOf(change);
  // Also when it joined what was typed just before it: the offer then belongs to that same step.
  if (name === "paste") steps.pasteTime = change.time;
  if (depth === was) {
    // Joined to the last step.
    steps.names = steps.names.slice(0, was);
    if (depth > 0) steps.names[depth - 1] = joined(steps.names[depth - 1] ?? null, name);
    return;
  }
  // A new step; the history may have let go of its oldest ones in the same move.
  steps.names = [...steps.names.slice(0, was), name].slice(-depth);
  while (steps.names.length < depth) steps.names.unshift(null);
}

function joined(before: UndoName | null, now: UndoName | null): UndoName | null {
  if (before === now) return before;
  if (before === "paste" && now !== null && isOffer(now)) return `paste+${now}`;
  const both = [before, now];
  return both.includes("text") && both.includes("delete") ? "text" : null;
}

const isOffer = (name: UndoName): name is PasteOffer => OFFERS.has(name);

function nameOf(tr: Transaction): UndoName | null {
  const own = named.get(tr);
  if (own !== undefined) return own;
  if (isFindReplaceTransaction(tr)) return "replace";
  // The application's own change on the student's click has no name unless it gave itself one.
  if (isAppChange(tr)) return null;
  const event: unknown = tr.getMeta("uiEvent");
  if (event === "paste" || event === "cut" || event === "drop") return event;
  return tr.steps.map((step, i) => stepName(step, tr.docs[i]!)).reduce(joined);
}

function stepName(step: Step, doc: ProseMirrorNode): UndoName | null {
  if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) return LOOK_MARKS.has(step.mark.type.name) ? "format" : null;
  if (step instanceof ReplaceStep) {
    const { content } = step.slice;
    if (content.size === 0) return "delete";
    // An empty paragraph from Enter is text input too; a table, a picture or a citation is not.
    let plain = true;
    content.descendants((node) => { plain &&= node.isText || node.type.name === "hardBreak" || (!node.isLeaf && !node.isAtom); return plain; });
    return plain ? "text" : null;
  }
  if (step instanceof ReplaceAroundStep) {
    const before = doc.nodeAt(step.from);
    const after = step.slice.content.firstChild;
    // The kind of a paragraph, a list or a quote; the same block with other attributes is a look only when it is aligned.
    if (before === null || after === null || before.type !== after.type) return "format";
    return before.attrs.textAlign !== after.attrs.textAlign ? "format" : null;
  }
  return null;
}
