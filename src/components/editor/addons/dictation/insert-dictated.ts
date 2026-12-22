import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";

import { asDictation } from "@/editor";

/**
 * Writes one dictated phrase at the cursor, with a space after it (and before it, when the cursor stands right after
 * a word). False when the editor takes no text. The phrase comes a moment after it was said, so it never replaces what
 * the student has selected meanwhile (it goes after it) and never takes the focus from where they are typing now. The
 * change is declared as dictation: the record names it input without a key (`keyless-input`), not a paste.
 */
export function insertDictatedPhrase(editor: Editor | null, phrase: string): boolean {
  const text = phrase.replace(/\s+/gu, " ").trim();
  if (!text || !editor || editor.isDestroyed || !editor.isEditable) return false;
  const { doc, selection } = editor.state;
  const $at = selection.$to.parent.isTextblock ? selection.$to : Selection.near(selection.$to).$to;
  if (!$at.parent.isTextblock) return false;
  const before = doc.textBetween($at.start(), $at.pos, "", "\ufffc").slice(-1);
  const words = `${before === "" || /[\s([{„“"'‘–—-]/u.test(before) ? "" : " "}${text} `;
  return editor.commands.command(({ tr }) => {
    asDictation(tr).insertText(words, $at.pos);
    tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map($at.pos)), -1));
    if (editor.isFocused) tr.scrollIntoView();
    return true;
  });
}
