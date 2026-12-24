"use client";

// ED-OGL-7: the sample's "Izvoz rada" dialog (tools.js `export`): a row for every way out of the editor. The Word file
// and the print preview (with our server PDF inside) are the page's own; the plain text and the copy are made here.
import { useState } from "react";

import { OglEntry, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { OglLead } from "../ogl-naredbe-b/OglRow";
import { requestDialog, useDialogOffered, useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { askPrintPreview, askWordDownload } from "../../../../../../src/components/editor/print-export/print-event";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { copyText } from "./copy-text";
import { docParts } from "./doc-parts";
import { oglAlatiHr } from "./messages.hr";
import { downloadPlainText, plainTextFileName, workToPlainText } from "./plain-text";

const t = oglAlatiHr.export;

/** `saved`: false for a text no version of which is kept as a work (a skica): the Word file and the print preview are made from one. */
export function ExportDialog({ title, saved = true }: { title: string; saved?: boolean }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const editor = useLocalEditorIfAny();
  const toast = useStudentToast();
  useDialogRequest("export", () => { setManual(null); setOpen(true); });
  const page = useDialogOffered("pageFormat");
  const evidence = useDialogOffered("evidence");
  const latex = useDialogOffered("latex");
  const live = !!editor && !editor.isDestroyed;
  const close = () => { setOpen(false); setManual(null); };

  const wholeText = (): string => {
    if (!editor || editor.isDestroyed) return "";
    const parts = docParts(editor.getJSON());
    return workToPlainText(parts.blocks, parts.footnotes);
  };
  const selectedText = (): string => {
    if (!editor || editor.isDestroyed) return "";
    const { from, to, empty } = editor.state.selection;
    return empty ? "" : editor.state.doc.textBetween(from, to, "\n\n");
  };

  const saveText = () => {
    const text = wholeText();
    if (text.trim() === "") { toast(t.empty); return; }
    downloadPlainText(text, plainTextFileName(title));
    toast(t.txtStarted);
    close();
  };
  const copy = async () => {
    const selection = selectedText();
    const result = await copyText(selection, wholeText());
    if (result.kind === "empty") { toast(t.empty); return; }
    if (result.kind === "manual") { setManual(result.text); return; }
    toast(selection.trim() !== "" ? t.copiedSelection : t.copied);
    close();
  };

  if (!open) return null;
  return (
    <OglModal title={manual === null ? t.title : t.manualTitle} onClose={close}>
      {manual !== null ? (
        <>
          <OglNote>{t.manualNote}</OglNote>
          <textarea readOnly autoFocus value={manual} onFocus={(e) => e.currentTarget.select()} aria-label={t.manualTitle} />
        </>
      ) : (
        <>
          <OglLead title={title} />
          {saved && <OglEntry icon="FileDown" title={t.docx.title} small={t.docx.note} onClick={() => { close(); askWordDownload(); }} />}
          {saved && <OglEntry icon="Printer" title={t.print.title} small={t.print.note} onClick={() => { close(); askPrintPreview(); }} />}
          {live && <OglEntry icon="FileText" title={t.txt.title} small={t.txt.note} onClick={saveText} />}
          {latex && <OglEntry icon="FileText" title={t.latex.title} small={t.latex.note} onClick={() => { close(); requestDialog("latex"); }} />}
          {live && <OglEntry icon="Copy" title={t.copy.title} small={t.copy.note} onClick={() => { void copy(); }} />}
          {page && <OglEntry icon="FileText" title={t.page.title} small={t.page.note} onClick={() => { close(); requestDialog("pageFormat"); }} />}
          {evidence && <OglEntry icon="FileDown" title={t.evidence.title} small={t.evidence.note} onClick={() => { close(); requestDialog("evidence"); }} />}
          <OglNote>{t.note}</OglNote>
        </>
      )}
    </OglModal>
  );
}
