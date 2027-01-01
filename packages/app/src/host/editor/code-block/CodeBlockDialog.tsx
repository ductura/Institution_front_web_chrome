"use client";

// WEB-V21-STEM-KOD-BLOK: dijalog „Blok koda”: jezik s popisa i naslov ispisa (do 300 znakova). Ručni unos ide kroz
// `onConfirm`, a uvoz u novi blok kroz zaseban pregled i potvrdu. Kod se samo uređuje kao tekst, nikad se ne izvršava.
// ED-OGL-4: the sample's sheet and field look.
import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useLocalDocumentId, useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import styles from "../shell/ogl-dialog.module.css";
import { tidyCaption, validCodeBlockProps, type CodeBlockProps } from "./code-commands.ts";
import { MAX_CODE_CAPTION_CODE_POINTS, isCodeLanguage, languageChoices } from "./highlight.ts";
import { CodeFile } from "./CodeFile";
import { codeBlockHr as t, codeFileHr } from "./messages.hr.ts";

export type CodeBlockDialogProps = {
  open: boolean;
  newBlockEditor?: Editor | null;
  initial?: CodeBlockProps | null;
  /** Vrati false kad editor odbije vrijednosti: dijalog ostaje otvoren i zadržava unos. */
  onConfirm: (result: CodeBlockProps) => boolean | void;
  onClose: () => void;
};

export function CodeBlockDialog({ open, newBlockEditor, initial, onConfirm, onClose }: CodeBlockDialogProps) {
  const documentId = useLocalDocumentId();
  const local = useLocalEditorIfAny();
  const canImport = !!documentId && !!local && local === newBlockEditor && !local.isDestroyed && local.isEditable &&
    !!local.schema.marks.imported && !!local.schema.nodes.codeBlock;
  const [target, setTarget] = useState<{ editor: Editor; documentId: string } | null>(null);
  const [language, setLanguage] = useState<string>(initial?.language ?? "");
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (open) { setTarget(null); setLanguage(initial?.language ?? ""); setCaption(initial?.caption ?? ""); setRefused(false); }
  }, [open, initial?.language, initial?.caption]);

  const length = Array.from(tidyCaption(caption) ?? "").length;
  const result: CodeBlockProps = { language: isCodeLanguage(language) ? language : null, caption: tidyCaption(caption) };
  const canConfirm = validCodeBlockProps(result);
  const message = refused ? t.refused : length > MAX_CODE_CAPTION_CODE_POINTS ? t.captionTooLong(length, MAX_CODE_CAPTION_CODE_POINTS) : undefined;
  const confirm = () => { if (canConfirm && onConfirm(result) === false) setRefused(true); };

  if (target) {
    return <Dialog open={open} sheet title={t.dialogTitle} onClose={onClose}
      actions={<Button type="button" tone="quiet" onClick={onClose}>{t.cancel}</Button>}>
      {open && canImport && target.editor === local && target.documentId === documentId
        ? <CodeFile editor={target.editor} documentId={documentId} initialLanguage={result.language} onDone={onClose} />
        : <p role="alert">{codeFileHr.refused}</p>}
    </Dialog>;
  }

  return (
    <Dialog open={open} sheet title={t.dialogTitle} onClose={onClose} error={message} initialFocus={first}
      actions={<>
        <Button type="button" tone="quiet" onClick={onClose}>{t.cancel}</Button>
        <Button type="button" disabled={!canConfirm} onClick={confirm}>{t.confirm}</Button>
      </>}>
      <p className={styles.note}>{t.dialogHint}</p>
      <label className={styles.field}><span>{t.language}</span>
        <select ref={first} value={language} onChange={(event) => { setLanguage(event.target.value); setRefused(false); }}>
          <option value="">{t.languageNone}</option>
          {languageChoices(initial?.language ?? null).map((value) => <option key={value} value={value}>{t.languageNames[value]}</option>)}
        </select></label>
      <label className={styles.field}><span>{t.caption}</span>
        <input type="text" value={caption} onChange={(event) => { setCaption(event.target.value); setRefused(false); }} />
        <small className={styles.note}>{t.captionCounter(length, MAX_CODE_CAPTION_CODE_POINTS)}</small></label>
      {canImport && local && <Button type="button" tone="quiet" onClick={() => setTarget({ editor: local, documentId })}>{codeFileHr.open}</Button>}
    </Dialog>
  );
}
