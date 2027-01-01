import type { Editor } from "@tiptap/react";

import { tableInUse } from "../../../../packages/app/src/host/editor/table/table-edit";
import { requestToolbarAction, toolbarActionOffered, type ToolbarPaletteRequest } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { editorCommandsHr as text } from "./messages.hr";

type Door = { run?: () => void; hint?: string; disabled?: boolean };
type Later = (fn?: () => void) => (() => void) | undefined;
type Edit = (fn: () => void) => () => void;

/**
 * The marks "Ukloni oblikovanje" takes off (the sample's execCommand('removeFormat')): the character formatting only.
 * Never unsetAllMarks: link, lang, paste and imported carry the work's evidence and meaning, not its look.
 */
export const CLEAN_MARKS = ["bold", "italic", "underline", "strike", "sup", "sub", "textColor", "highlight", "smallCaps", "letterSpacing"] as const;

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
  // Contract v4 §3: never `sup` with `sub` (validate-marks-v4.ts), so setting one takes the other off.
  const other = name === "sup" ? "sub" : name === "sub" ? "sup" : null;
  const toggle = () => {
    const chain = editor.chain().focus();
    if (other && editor.schema.marks[other] && !editor.isActive(name)) chain.unsetMark(other);
    chain.toggleMark(name).run();
  };
  return { run: edit(toggle), hint: text.selectedText, disabled: !editor.isEditable || editor.state.selection.empty };
}

/** An entry the toolbar answers (sample-c-answers.tsx); listed disabled while the toolbar would not run it. */
function toolbarDoor(name: ToolbarPaletteRequest, later: Later, hint?: string, disabled = false, unoffered?: string): Door {
  const offered = toolbarActionOffered(name);
  return { run: later(() => { requestToolbarAction(name); }), hint: offered ? hint : (unoffered ?? text.notAvailable), disabled: disabled || !offered };
}

/**
 * ED-OGL-3C: the doors of the sample's Umetanje (Poveznica, Formula, Formula unutar retka, Kemijska formula, Kôd,
 * Prijelom stranice, Dijelovi rada, Naslovnica) and Oblikovanje (Precrtano, Indeks, Eksponent, Marker, Ukloni
 * oblikovanje, Uredi tablicu, Velika i mala slova) entries, keyed by the sample's ids (sample-commands.ts).
 */
export function sampleDoorsC(editor: Editor, later: Later, edit: Edit): Record<string, Door> {
  const empty = editor.state.selection.empty;
  // The command acts on the cell last used; a table picked as a block has none yet.
  const inCell = tableInUse(editor) !== null;
  const tableHint = !inCell && editor.isActive("table") ? text.allTools.inCell : text.sample.inTable;
  const inLink = editor.isActive("link");
  return {
    // startLink edits the link at the caret too (extendMarkRange); elsewhere it needs a selection.
    link: toolbarDoor("link", later, empty && !inLink ? text.selectedText : undefined, empty && !inLink),
    // The formula and code hosts answer while their add-on is on (Dodaci editora) and the work offers them.
    math: toolbarDoor("formula", later, undefined, false, text.sample.addon),
    inline: toolbarDoor("inlineFormula", later, undefined, false, text.sample.addon),
    chem: toolbarDoor("chem", later, undefined, false, text.sample.addon),
    code: toolbarDoor("codeBlock", later, undefined, false, text.sample.addon),
    pageBreak: toolbarDoor("pageBreak", later),
    part: toolbarDoor("workParts", later),
    cover: toolbarDoor("cover", later),
    strike: markDoor(editor, "strike", edit),
    sub: markDoor(editor, "sub", edit),
    sup: markDoor(editor, "sup", edit),
    highlight: toolbarDoor("marker", later),
    clean: { run: edit(() => { cleanFormatting(editor); }), hint: text.selectedText, disabled: !editor.isEditable || empty },
    tables: toolbarDoor("editTable", later, tableHint, !inCell),
    // tools.js transform: "Prvo odaberi tekst." without a selection, so the entry waits for one.
    transform: toolbarDoor("caseMenu", later, text.selectedText, !editor.isEditable || empty),
  };
}
