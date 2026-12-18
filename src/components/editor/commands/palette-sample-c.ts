import type { Editor } from "@tiptap/react";

import { requestToolbarAction, toolbarActionOffered, type ToolbarPaletteRequest } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { editorCommandsHr as text } from "./messages.hr";

type Door = { run?: () => void; hint?: string; disabled?: boolean };
type Later = (fn?: () => void) => (() => void) | undefined;
type Edit = (fn: () => void) => () => void;

/**
 * The marks "Ukloni oblikovanje" takes off (the sample's execCommand('removeFormat')): the character formatting only.
 * Never unsetAllMarks: link, lang, paste and imported carry the work's evidence and meaning, not its look.
 */
export const CLEAN_MARKS = ["bold", "italic", "underline", "strike", "sup", "sub", "highlight"] as const;

/** Takes the character formatting off the selection; returns whether anything was there to take. */
export function cleanFormatting(editor: Editor): boolean {
  const { from, to, empty } = editor.state.selection;
  if (empty) return false;
  const types = CLEAN_MARKS.flatMap((name) => editor.schema.marks[name] ?? []);
  const present = types.filter((type) => editor.state.doc.rangeHasMark(from, to, type));
  if (present.length === 0) return false;
  const tr = editor.state.tr;
  for (const type of present) tr.removeMark(from, to, type);
  editor.view.dispatch(tr);
  return true;
}

/** A mark the sample toggles on the selection (tools.js toolFmt); the v4 sheet has no strike, so it says why. */
function markDoor(editor: Editor, name: "strike" | "sup" | "sub", edit: Edit): Door {
  const type = editor.schema.marks[name];
  if (!type) return { run: () => {}, hint: text.sample.newSchema, disabled: true };
  const toggle = () => { editor.chain().focus().toggleMark(name).run(); };
  return { run: edit(toggle), hint: text.selectedText, disabled: !editor.isEditable || editor.state.selection.empty };
}

/** An entry the toolbar answers (sample-c-answers.tsx); listed disabled while the toolbar would not run it. */
function toolbarDoor(name: ToolbarPaletteRequest, later: Later, hint?: string, disabled = false): Door {
  const offered = toolbarActionOffered(name);
  return { run: later(() => { requestToolbarAction(name); }), hint: offered ? hint : (hint ?? text.notAvailable), disabled: disabled || !offered };
}

/**
 * ED-OGL-3C: the doors of the sample's Umetanje (Poveznica, Formula, Formula unutar retka, Kemijska formula, Kôd,
 * Prijelom stranice, Dijelovi rada, Naslovnica) and Oblikovanje (Precrtano, Indeks, Eksponent, Marker, Ukloni
 * oblikovanje, Uredi tablicu, Velika i mala slova) entries, keyed by the sample's ids (sample-commands.ts).
 */
export function sampleDoorsC(editor: Editor, later: Later, edit: Edit): Record<string, Door> {
  const empty = editor.state.selection.empty;
  const inTable = editor.isActive("table");
  return {
    link: toolbarDoor("link", later, empty ? text.selectedText : undefined, empty),
    math: toolbarDoor("formula", later),
    inline: toolbarDoor("inlineFormula", later),
    chem: toolbarDoor("chem", later),
    code: toolbarDoor("codeBlock", later),
    pageBreak: toolbarDoor("pageBreak", later),
    part: toolbarDoor("workParts", later),
    cover: toolbarDoor("cover", later),
    strike: markDoor(editor, "strike", edit),
    sub: markDoor(editor, "sub", edit),
    sup: markDoor(editor, "sup", edit),
    highlight: toolbarDoor("marker", later),
    clean: { run: edit(() => { cleanFormatting(editor); }), hint: text.selectedText, disabled: !editor.isEditable || empty },
    tables: toolbarDoor("editTable", later, text.sample.inTable, !inTable),
    // tools.js transform: "Prvo odaberi tekst." without a selection, so the entry waits for one.
    transform: toolbarDoor("caseMenu", later, text.selectedText, !editor.isEditable || empty),
  };
}
