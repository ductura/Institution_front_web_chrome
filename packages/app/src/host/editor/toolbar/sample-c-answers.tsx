"use client";

// ED-OGL-3C: the toolbar's answers to the sample entries of "Svi alati" (Umetanje: Poveznica, Formula, Formula unutar
// retka, Kemijska formula, Kôd, Prijelom stranice, Dijelovi rada, Naslovnica; Oblikovanje: Marker, Velika i mala slova).
// Each runs the toolbar's own host, the same one its Umetni item or tool button runs, and is offered only while that one
// would be enabled; the palette lists the entry disabled otherwise (palette-sample-c.ts).
import { useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/core";

import { CaseDialog } from "@/components/editor/commands/CaseDialog";
import { coverCardState } from "@/components/editor/pages/CoverCard";
import { CoverDialog } from "@/components/editor/pages/CoverDialog";
import { applyCover, coverDraftOf, readCover, sheetHasCover } from "@/components/editor/pages/cover-v4";
import { requestSelectionAction } from "../selection-bubble/selection-action-event";
import { useToolbarActionRequest } from "./palette-request";

type Door = { run: () => void; enabled: boolean };
export type SampleCAnswers = {
  editor: Editor | null;
  writeOk: boolean;
  schemaVersion: number | undefined;
  coverRules: readonly string[];
  link: Door;
  formula: Door;
  inlineFormula: Door;
  chem: Door;
  codeBlock: Door;
  pageBreak: Door;
  workParts: Door;
  marker: Door;
  /** Umetni › Uredi tablicu…, the table dialog of the table at the caret (the palette offers it only in a table). */
  editTable: Door;
};

/** Whether the work's cover can be edited now (the same state CoverCard and Lekta › Naslovnica read). */
export function coverOpen(editor: Editor | null, schemaVersion: number | undefined, writeOk: boolean): boolean {
  if (!editor || editor.isDestroyed) return false;
  const editable = writeOk && editor.isEditable;
  return coverCardState({ schemaVersion, sheet: { hasCover: sheetHasCover(editor), editable }, readOnly: !editable }) === "open";
}

export function useSampleCAnswers(a: SampleCAnswers): ReactNode {
  useToolbarActionRequest("link", a.link.run, a.writeOk && a.link.enabled);
  useToolbarActionRequest("formula", a.formula.run, a.writeOk && a.formula.enabled);
  useToolbarActionRequest("inlineFormula", a.inlineFormula.run, a.writeOk && a.inlineFormula.enabled);
  useToolbarActionRequest("chem", a.chem.run, a.writeOk && a.chem.enabled);
  useToolbarActionRequest("codeBlock", a.codeBlock.run, a.writeOk && a.codeBlock.enabled);
  useToolbarActionRequest("pageBreak", a.pageBreak.run, a.writeOk && a.pageBreak.enabled);
  useToolbarActionRequest("workParts", a.workParts.run, a.writeOk && a.workParts.enabled);
  useToolbarActionRequest("marker", a.marker.run, a.writeOk && a.marker.enabled);
  useToolbarActionRequest("editTable", a.editTable.run, a.writeOk && a.editTable.enabled);

  const [cover, setCover] = useState(false);
  const [caseMenu, setCaseMenu] = useState(false);
  const canCover = coverOpen(a.editor, a.schemaVersion, a.writeOk);
  useToolbarActionRequest("cover", () => setCover(true), canCover);
  // The sample asks for a selection first ("Prvo odaberi tekst."); the palette offers the entry only with one.
  useToolbarActionRequest("caseMenu", () => setCaseMenu(true), a.writeOk);

  const editor = a.editor;
  const refocus = () => { if (editor && !editor.isDestroyed) editor.commands.focus(); };
  return <>
    {cover && editor && canCover ? <CoverDialog value={coverDraftOf(readCover(editor))} rules={a.coverRules}
      onApply={(draft) => {
        if (!coverOpen(editor, a.schemaVersion, a.writeOk)) return false;
        const done = applyCover(editor, draft);
        return done === "set" || done === "unchanged";
      }} onClose={() => { setCover(false); refocus(); }} /> : null}
    {caseMenu ? <CaseDialog onClose={() => { setCaseMenu(false); refocus(); }}
      // As the palette's own case commands do (later()), the change runs once the dialog has closed and the sheet has focus.
      onPick={(entry) => { setCaseMenu(false); refocus(); setTimeout(() => { requestSelectionAction(entry); }, 0); }} /> : null}
  </>;
}
