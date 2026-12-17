"use client";

// ED-OGL-7: the sample's "Izvoz rada" dialog (tools.js `export`): a row for every way out of the editor. The Word file
// and the print preview (with our server PDF inside) are the page's own; the plain text and the copy are made here.
import { useState, type ReactNode } from "react";
import { Button, Dialog } from "@ductura/ui";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { askPrintPreview, askWordDownload } from "../../../../../../src/components/editor/print-export/print-event";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { CHEVRON, FILE, FILE_CHECK, Glyph } from "../dialogs-b/Glyph";
import styles from "../dialogs-b/DialogsB.module.css";
import { copyText } from "./copy-text";
import { docParts } from "./doc-parts";
import { oglAlatiHr } from "./messages.hr";
import { downloadPlainText, plainTextFileName, workToPlainText } from "./plain-text";

const t = oglAlatiHr.export;

function Row({ icon, title, note, onClick }: { icon: string; title: string; note: string; onClick: () => void }): ReactNode {
  return (
    <li>
      <button type="button" className={styles.row} onClick={onClick}>
        <Glyph d={icon} />
        <span className={styles.rowText}><strong>{title}</strong><small>{note}</small></span>
        <Glyph d={CHEVRON} />
      </button>
    </li>
  );
}

export function ExportDialog({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const editor = useLocalEditorIfAny();
  const toast = useStudentToast();
  useDialogRequest("export", () => { setManual(null); setOpen(true); });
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

  return (
    <Dialog open={open} sheet title={manual === null ? t.title : t.manualTitle} onClose={close}
      actions={<Button tone="primary" onClick={close}>{t.close}</Button>}>
      {manual !== null ? (
        <>
          <p className={styles.note}>{t.manualNote}</p>
          <textarea className={styles.field} readOnly autoFocus value={manual} onFocus={(e) => e.currentTarget.select()} aria-label={t.manualTitle} />
        </>
      ) : (
        <>
          <ul className={styles.list}>
            <Row icon={FILE_CHECK} title={t.docx.title} note={t.docx.note} onClick={() => { close(); askWordDownload(); }} />
            <Row icon={FILE} title={t.print.title} note={t.print.note} onClick={() => { close(); askPrintPreview(); }} />
            {live && <Row icon={FILE} title={t.txt.title} note={t.txt.note} onClick={saveText} />}
            {live && <Row icon={FILE} title={t.copy.title} note={t.copy.note} onClick={() => { void copy(); }} />}
          </ul>
          <p className={styles.note}>{t.note}</p>
        </>
      )}
    </Dialog>
  );
}
