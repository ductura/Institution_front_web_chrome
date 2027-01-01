import type { Editor } from "@tiptap/core";
import type { Node, ResolvedPos } from "@tiptap/pm/model";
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
  const under = underHeading(doc, $at);
  const before = under ? "" : doc.textBetween($at.start(), $at.pos, "", "\ufffc").slice(-1);
  const words = `${before === "" || /[\s([{„“"'‘–—-]/u.test(before) ? "" : " "}${text} `;
  return editor.commands.command(({ tr }) => {
    let pos = under ? under.pos : $at.pos;
    if (under?.newParagraph) {
      asDictation(tr).insert(pos, doc.type.schema.nodes.paragraph!.create());
      pos += 1;
    }
    asDictation(tr).insertText(words, pos);
    tr.setSelection(Selection.near(tr.doc.resolve(pos + words.length), -1));
    if (editor.isFocused) tr.scrollIntoView();
    return true;
  });
}

/**
 * Dictation started on a chapter heading writes under it, not into it (EF-286): at the end of that heading's own text,
 * in the empty paragraph there or in a new one. The work's title (level 1) and an empty heading take the words
 * themselves. Null when the words go where the cursor is.
 */
function underHeading(doc: Node, $at: ResolvedPos): { pos: number; newParagraph: boolean } | null {
  const heading = $at.parent;
  if ($at.depth !== 1 || heading.type.name !== "heading" || Number(heading.attrs.level) < 2 || !heading.textContent.trim()) return null;
  let index = $at.index(0) + 1;
  let end = $at.after(1);
  while (index < doc.childCount && doc.child(index).type.name !== "heading" && doc.child(index).type.name !== "pageBreak") {
    end += doc.child(index).nodeSize;
    index += 1;
  }
  const last = doc.child(index - 1);
  if (last.type.name === "paragraph" && last.content.size === 0) return { pos: end - 1, newParagraph: false };
  return { pos: end, newParagraph: true };
}
