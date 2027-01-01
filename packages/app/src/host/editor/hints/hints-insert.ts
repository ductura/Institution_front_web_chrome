// ORIG-VRSTA-WEB: what a hint's action writes into the text is the application's, so it keeps no kind of origin
// (never `unknown_input`). The callers check that the work is editable first. Where the caller passes `commit`, the
// text changes only after the point before it is kept (R-139); without one it stays as it was and `done` says why.
import type { Editor } from "@tiptap/core";

import { appChange } from "@/components/editor/origin/origin-tracker";
import type { Transaction } from "@tiptap/pm/state";

import { withPoint, type CommitFix, type FixResult } from "../fix-checkpoint/fix-checkpoint";
import { replacementFor, type Hint } from "./hints-model";

/** How a hint's change is made: through the point before it, and what the caller does with the answer. */
export type Through = { readonly commit?: CommitFix; readonly done?: (result: FixResult) => void };

function change(editor: Editor, write: (tr: Transaction) => Transaction, { commit, done }: Through): boolean {
  if (!editor.isEditable) return false;
  const tr = editor.state.tr;
  appChange()({ tr });
  withPoint(commit, editor, write(tr).scrollIntoView(), (result) => {
    if (result.applied) editor.commands.focus();
    done?.(result);
  });
  return true;
}

/** "Zamijeni": the hinted word becomes the chosen alternative. */
export function replaceHinted(editor: Editor, hint: Hint, alt: string, through: Through = {}): boolean {
  const text = replacementFor(hint, editor.state.doc.textBetween(hint.from, hint.to, "", "￼"), alt);
  return change(editor, (tr) => tr.insertText(text, hint.from, hint.to), through);
}

/** "Označi [izvor]": writes " [izvor]" after the hinted place. */
export function markHintedSource(editor: Editor, hint: Hint, through: Through = {}): boolean {
  return change(editor, (tr) => tr.insertText(" [izvor]", hint.to), through);
}

/** A transition phrase put in front of the hinted word, whose first letter goes lower case. */
export function insertHintPhrase(editor: Editor, hint: Hint, text: string, through: Through = {}): boolean {
  const start = text.split("…")[0] ?? "";
  const first = editor.state.doc.textBetween(hint.from, Math.min(hint.to, hint.from + 1));
  return change(editor, (tr) => tr.insertText(`${start}${first.toLocaleLowerCase("hr")}`, hint.from, hint.from + first.length), through);
}
