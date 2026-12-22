"use client";

// WEB-V21-STEM-KOD-BLOK: dijalog „Blok koda”: jezik s popisa i naslov ispisa (do 300 znakova). Rezultat izlazi
// kroz `onConfirm`; dijalog ne dira dokument. Kod se samo uređuje kao tekst, nikad se ne izvršava.
// ED-OGL-4: the sample's sheet and field look.
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { tidyCaption, validCodeBlockProps, type CodeBlockProps } from "./code-commands.ts";
import { CODE_LANGUAGES, MAX_CODE_CAPTION_CODE_POINTS, isCodeLanguage } from "./highlight.ts";
import { codeBlockHr as t } from "./messages.hr.ts";

export type CodeBlockDialogProps = {
  open: boolean;
  initial?: CodeBlockProps | null;
  /** Vrati false kad editor odbije vrijednosti: dijalog ostaje otvoren i zadržava unos. */
  onConfirm: (result: CodeBlockProps) => boolean | void;
  onClose: () => void;
};

export function CodeBlockDialog({ open, initial, onConfirm, onClose }: CodeBlockDialogProps) {
  const [language, setLanguage] = useState<string>(initial?.language ?? "");
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (open) { setLanguage(initial?.language ?? ""); setCaption(initial?.caption ?? ""); setRefused(false); }
  }, [open, initial?.language, initial?.caption]);

  const length = Array.from(tidyCaption(caption) ?? "").length;
  const result: CodeBlockProps = { language: isCodeLanguage(language) ? language : null, caption: tidyCaption(caption) };
  const canConfirm = validCodeBlockProps(result);
  const message = refused ? t.refused : length > MAX_CODE_CAPTION_CODE_POINTS ? t.captionTooLong(length, MAX_CODE_CAPTION_CODE_POINTS) : undefined;
  const confirm = () => { if (canConfirm && onConfirm(result) === false) setRefused(true); };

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
          {CODE_LANGUAGES.map((value) => <option key={value} value={value}>{t.languageNames[value]}</option>)}
        </select></label>
      <label className={styles.field}><span>{t.caption}</span>
        <input type="text" value={caption} onChange={(event) => { setCaption(event.target.value); setRefused(false); }} />
        <small className={styles.note}>{t.captionCounter(length, MAX_CODE_CAPTION_CODE_POINTS)}</small></label>
    </Dialog>
  );
}
