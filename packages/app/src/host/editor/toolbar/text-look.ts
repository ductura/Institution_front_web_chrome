// ED-POB-113 and ED-POB-114.b: the line under the text with its kind and color, and the color of the text. Both are
// marks of document v5 only.
import type { Editor } from "@tiptap/core";

import { isDocumentColor, type UnderlineStyle } from "../../../../../editor-core/src/document/document/schema";
import type { DocumentColor } from "../../../../../editor-core/src/document/document/layout-v5";

export type TextLookMark = "underlineStyle" | "textColor";
export const LAST_TEXT_COLOR_KEY = "ductura.editor.lastTextColor";

export function textLookOffered(editor: Editor | null | undefined, mark: TextLookMark, version?: number): editor is Editor {
  return version === 5 && !!editor && !editor.isDestroyed && !!editor.schema.marks[mark];
}

/** Whether the mark can go on here: the block takes it (a code block does not) and the work is editable. */
export function textLookCan(editor: Editor, mark: TextLookMark): boolean {
  if (!editor.isEditable) return false;
  return editor.isActive(mark) || editor.can().setMark(mark, mark === "textColor" ? { color: "red" } : { style: "wavy" });
}

export function lastTextColor(): DocumentColor | null {
  try {
    const value = window.localStorage.getItem(LAST_TEXT_COLOR_KEY);
    return isDocumentColor(value) ? value : null;
  } catch {
    return null;
  }
}

export function setTextColor(editor: Editor | null | undefined, color: DocumentColor | null, version?: number): void {
  if (!textLookOffered(editor, "textColor", version) || !editor.isEditable) return;
  const chain = editor.chain().focus();
  if (!color) {
    chain.unsetMark("textColor", { extendEmptyMarkRange: true }).run();
    return;
  }
  chain.setMark("textColor", { color }).run();
  try {
    window.localStorage.setItem(LAST_TEXT_COLOR_KEY, color);
  } catch { /* A browser that refuses storage only forgets the last color. */ }
}

/** A single line without a color is the plain `underline`; `null` takes both off. */
export function setUnderline(
  editor: Editor | null | undefined, line: { style: UnderlineStyle; color: DocumentColor | null } | null, version?: number,
): void {
  if (!textLookOffered(editor, "underlineStyle", version) || !editor.isEditable) return;
  const chain = editor.chain().focus();
  if (!line) {
    chain.unsetMark("underline", { extendEmptyMarkRange: true }).unsetMark("underlineStyle", { extendEmptyMarkRange: true }).run();
  } else if (line.style === "single" && !line.color) {
    chain.setMark("underline").run();
  } else {
    chain.setMark("underlineStyle", line).run();
  }
}
