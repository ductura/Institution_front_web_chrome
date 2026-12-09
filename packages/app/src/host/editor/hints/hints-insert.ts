// ORIG-VRSTA-WEB: what a hint's action writes into the text is the application's, so it keeps no kind of origin
// (never `unknown_input`). The callers check that the work is editable first.
import type { Editor } from "@tiptap/core";

import { appChange } from "@/components/editor/origin/origin-tracker";

import { replacementFor, type Hint } from "./hints-model";

/** "Zamijeni": the hinted word becomes the chosen alternative. */
export function replaceHinted(editor: Editor, hint: Hint, alt: string): boolean {
  const text = replacementFor(hint, editor.state.doc.textBetween(hint.from, hint.to, "", "￼"), alt);
  return editor.chain().command(appChange()).focus().insertContentAt({ from: hint.from, to: hint.to }, text).run();
}

/** "Označi [izvor]": writes " [izvor]" after the hinted place. */
export function markHintedSource(editor: Editor, hint: Hint): boolean {
  return editor.chain().command(appChange()).focus().insertContentAt(hint.to, " [izvor]").run();
}

/** A transition phrase put in front of the hinted word, whose first letter goes lower case. */
export function insertHintPhrase(editor: Editor, hint: Hint, text: string): boolean {
  const start = text.split("…")[0] ?? "";
  const first = editor.state.doc.textBetween(hint.from, Math.min(hint.to, hint.from + 1));
  return editor.chain().command(appChange()).focus()
    .insertContentAt({ from: hint.from, to: hint.from + first.length }, `${start}${first.toLocaleLowerCase("hr")}`).run();
}
