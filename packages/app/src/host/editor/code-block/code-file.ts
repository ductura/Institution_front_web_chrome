import type { Editor, JSONContent } from "@tiptap/core";
import { isAllowedTrimmedText } from "../../../../../editor-core/src/document/document/forbidden";
import { insertImported } from "../import/insert-imported";
import { MAX_NUMBERED_LINES } from "./code-view";
import { MAX_CODE_CAPTION_CODE_POINTS, MAX_HIGHLIGHT_CODE_UNITS, type CodeLanguage } from "./highlight";
import { codeFileHr as t } from "./messages.hr";

export const CODE_FILE_BYTES = 1024 * 1024;

/** Local text only. Keep tabs and indentation, normalise line endings and reject binary or bidi controls. */
export function codeLines(bytes: ArrayBuffer): string[] | null {
  if (bytes.byteLength > CODE_FILE_BYTES) return null;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(text)) return null;
    return text.replace(/\r\n?/gu, "\n").replace(/\n$/u, "").split("\n");
  } catch {
    return null;
  }
}

/** Only an explicitly chosen file name and the inclusive slice can enter the document. */
export function codeSlice(lines: readonly string[], from: number, to: number, name: string | null, language: CodeLanguage | null):
  { error: string } | { text: string; caption: string; content: JSONContent } {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > lines.length) return { error: t.range };
  if (to - from + 1 > MAX_NUMBERED_LINES) return { error: t.shorter };
  const text = lines.slice(from - 1, to).join("\n");
  if (text.length > MAX_HIGHLIGHT_CODE_UNITS) return { error: t.shorter };
  if (!text.trim()) return { error: t.empty };
  const caption = (name === null ? "" : name + " · ") + t.caption(from, to);
  if ((name !== null && (!name.trim() || /[/\\]/u.test(name))) || !isAllowedTrimmedText(caption, MAX_CODE_CAPTION_CODE_POINTS)) {
    return { error: t.name };
  }
  return { caption, text, content: {
    type: "codeBlock", attrs: { language, caption }, content: [{ type: "text", text, marks: [{ type: "imported" }] }],
  } };
}

// Tiptap may return true even if a ProseMirror filter rejected the transaction.
export function importCodeBlock(editor: Editor, content: JSONContent): boolean {
  const before = editor.state.doc;
  return insertImported(editor, [content]) && !editor.isDestroyed && !editor.state.doc.eq(before);
}
