"use client";

// ED-OGL-7: the sample's "Izvoz rada" dialog (tools.js `export`): a row for every way out of the editor. The Word file
// and the print preview (with our server PDF inside) are the page's own; the plain text and the copy are made here.
import { lazy, Suspense, useState } from "react";

import { OglEntry, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { OglLead } from "../ogl-naredbe-b/OglRow";
import { requestDialog, useDialogOffered, useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { crossReferenceTargets } from "@/editor/cross-references";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import { sheetCandidate, useLocalEditorIfAny, useLocalSignedOutIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { askPrintPreview, askWordDownload } from "../../../../../../src/components/editor/print-export/print-event";
import { workText } from "../../../../../../src/components/editor/work-text";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { copyText } from "./copy-text";
import { oglAlatiHr } from "./messages.hr";
import { downloadPlainText, plainTextFileName } from "./plain-text";
import { buildTei } from "./tei";
import { askedFor, UncitedChoice } from "./UncitedChoice";

const t = oglAlatiHr.export;
const MarkerChoice = lazy(() => import("./MarkerChoice"));
const ListsChoice = lazy(() => import("./ListsChoice"));

/** `saved`: false for a text no version of which is kept as a work (a skica): the Word file and the print preview are made from one. */
export function ExportDialog({ title, saved = true, assignmentId }: { title: string; saved?: boolean; assignmentId?: string }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  // ED-POB-106: the sources on offer and those ticked, for this opening only.
  const [offered, setOffered] = useState<readonly string[]>([]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  // ED-POB-115: ticked for this opening only.
  const [plain, setPlain] = useState(false);
  const [lists, setLists] = useState(false);
  const editor = useLocalEditorIfAny();
  const toast = useStudentToast();
  useDialogRequest("export", () => { setManual(null); setOffered([]); setChosen(new Set()); setPlain(false); setLists(false); setOpen(true); });
  const page = useDialogOffered("pageFormat");
  const evidence = useDialogOffered("evidence");
  const latex = useDialogOffered("latex");
  const live = !!editor && !editor.isDestroyed;
  const signedOut = useLocalSignedOutIfAny();
  const teiAllowed = live && !signedOut && (!saved || !!assignmentId);
  const close = () => { setOpen(false); setManual(null); };

  const wholeText = (): string => (!editor || editor.isDestroyed ? "" : workText(editor.state.doc));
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
  const saveTei = () => {
    if (!teiAllowed || !editor || editor.isDestroyed) return;
    try {
      const { nodes, marks } = editor.schema;
      const version = nodes.formula ? (marks.strike ? 5 : 4) : nodes.footnote ? 3 : 1;
      const sheet = sheetCandidate(editor, version);
      if (!sheet) { toast(t.tei.failed); return; }
      if (editor.isEmpty) { toast(t.empty); return; }
      const labels = new Map(crossReferenceTargets(editor.state.doc).map(item => [item.id, item.text]));
      const xml = buildTei(sheet.doc, title, labels);
      downloadBlob(new Blob([xml], { type: "application/tei+xml;charset=utf-8" }), plainTextFileName(title).replace(/\.txt$/, ".tei.xml"));
      toast(t.txtStarted);
      close();
    } catch { toast(t.tei.failed); }
  };
  const copy = async () => {
    const selection = selectedText();
    const result = await copyText(selection, wholeText());
    if (result.kind === "empty") { toast(t.empty); return; }
    if (result.kind === "manual") { setManual(result.text); return; }
    toast(selection.trim() !== "" ? t.copiedSelection : t.copied);
    close();
  };

  const asked = askedFor(offered, chosen);
  // With something to choose, each way out says what it takes.
  const extra = offered.length > 0 ? t.uncited.added(asked.count) : null;
  const without = offered.length > 0 ? t.uncited.added(0) : null;
  const tooMany = asked.tooMany;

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
          {saved && live && <UncitedChoice editor={editor} assignmentId={assignmentId} chosen={chosen} onChosen={setChosen} onOffered={setOffered} />}
          {saved && live && <Suspense fallback={null}><MarkerChoice editor={editor} checked={plain} onChange={setPlain} /></Suspense>}
          {saved && live && <Suspense fallback={null}><ListsChoice editor={editor} checked={lists} disabled={plain} onChange={setLists} /></Suspense>}
          <OglLead title={title} />
          {saved && <OglEntry icon="FileDown" title={t.docx.title} small={extra ?? t.docx.note} disabled={tooMany} onClick={() => { close(); askWordDownload(document, asked.query, plain, lists); }} />}
          {saved && <OglEntry icon="Printer" title={t.print.title} small={extra ?? t.print.note} disabled={tooMany} onClick={() => { close(); askPrintPreview(document, asked.query, plain); }} />}
          {live && <OglEntry icon="FileText" title={t.txt.title} small={without ?? t.txt.note} onClick={saveText} />}
          {teiAllowed && <OglEntry icon="FileText" title={t.tei.title} small={t.tei.note} onClick={saveTei} />}
          {latex && <OglEntry icon="FileText" title={t.latex.title} small={without ?? t.latex.note} onClick={() => { close(); requestDialog("latex"); }} />}
          {live && <OglEntry icon="Copy" title={t.copy.title} small={without ?? t.copy.note} onClick={() => { void copy(); }} />}
          {page && <OglEntry icon="FileText" title={t.page.title} small={t.page.note} onClick={() => { close(); requestDialog("pageFormat"); }} />}
          {evidence && <OglEntry icon="FileDown" title={t.evidence.title} small={t.evidence.note} onClick={() => { close(); requestDialog("evidence"); }} />}
          <OglNote>{t.note}</OglNote>
        </>
      )}
    </OglModal>
  );
}
