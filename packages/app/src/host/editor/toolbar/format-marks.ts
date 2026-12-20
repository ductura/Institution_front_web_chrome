// ED-OGL-17 (a): Precrtano, Indeks, Eksponent and Ukloni oblikovanje on the toolbar (the sample's toolsMap strike, sub,
// sup and clean; tools.js toolFmt strikeThrough, subscript, superscript, removeFormat).
import type { Editor } from "@tiptap/core";

import { CLEAN_MARKS, cleanFormatting } from "../../../../../../src/components/editor/commands/palette-sample-c";

export type FormatMark = "strike" | "sub" | "sup";
export const FORMAT_MARKS: readonly FormatMark[] = ["strike", "sub", "sup"];

/** What the toolbar shows of the four tools: which mark is on and which tool cannot run here. */
export type FormatSnapshot = {
  strike: boolean;
  sub: boolean;
  sup: boolean;
  /** A tool the editor offers but cannot run where the selection is (a mark the block does not take, no selection to clean). */
  formatOff: { strike: boolean; sub: boolean; sup: boolean; clean: boolean };
};

const live = (editor: Editor | null | undefined): editor is Editor => !!editor && !editor.isDestroyed;

/**
 * The work's confirmed schema decides, not only the local schema: `sup` and `sub` are marks of document v4 and v5
 * (document-schema-v4 §3), `strike` of v5 only (STRING_MARKS_V5). A v1–v3 work offers none of the three.
 */
export function formatMarkOffered(editor: Editor | null | undefined, mark: FormatMark, version?: number): editor is Editor {
  const versionOk = mark === "strike" ? version === 5 : version === 4 || version === 5;
  return versionOk && live(editor) && !!editor.schema.marks[mark];
}

/** Ukloni oblikovanje needs no new mark: every schema has bold and italic to take off. */
export function cleanOffered(editor: Editor | null | undefined): editor is Editor {
  return live(editor) && CLEAN_MARKS.some((name) => !!editor.schema.marks[name]);
}

/** Whether the mark can go on here: the block takes it (a heading or code block may not) and the work is editable. */
function markCan(editor: Editor, mark: FormatMark): boolean {
  if (!editor.isEditable) return false;
  if (editor.isActive(mark)) return true;
  return editor.can().toggleMark(mark);
}

/** Whether the selection holds anything Ukloni oblikovanje takes off (the palette's cleanFormatting). */
function cleanCan(editor: Editor): boolean {
  const { from, to, empty } = editor.state.selection;
  if (!editor.isEditable || empty) return false;
  return CLEAN_MARKS.some((name) => {
    const type = editor.schema.marks[name];
    return !!type && editor.state.doc.rangeHasMark(from, to, type);
  });
}

export function formatSnapshot(editor: Editor | null | undefined, version?: number): FormatSnapshot {
  const on = (mark: FormatMark) => formatMarkOffered(editor, mark, version) && editor.isActive(mark);
  const off = (mark: FormatMark) => !formatMarkOffered(editor, mark, version) || !markCan(editor, mark);
  return {
    strike: on("strike"), sub: on("sub"), sup: on("sup"),
    formatOff: { strike: off("strike"), sub: off("sub"), sup: off("sup"), clean: !cleanOffered(editor) || !cleanCan(editor) },
  };
}

/**
 * Toggles one mark on the selection; returning focus without a position keeps the selection (also after Više).
 * Contract v4 §3: never `sup` with `sub` (validate-marks-v4.ts), so setting one takes the other off.
 */
export function toggleFormatMark(editor: Editor | null | undefined, mark: FormatMark, version?: number): void {
  if (!formatMarkOffered(editor, mark, version) || !editor.isEditable) return;
  const other = mark === "sup" ? "sub" : mark === "sub" ? "sup" : null;
  const chain = editor.chain().focus();
  if (other && editor.schema.marks[other] && !editor.isActive(mark)) chain.unsetMark(other);
  chain.toggleMark(mark).run();
}

/** Takes the character formatting off the selection, never link, lang, paste or imported (CLEAN_MARKS). */
export function clearFormatting(editor: Editor | null | undefined): void {
  if (!cleanOffered(editor) || !editor.isEditable) return;
  if (cleanFormatting(editor as Parameters<typeof cleanFormatting>[0])) editor.commands.focus();
}
