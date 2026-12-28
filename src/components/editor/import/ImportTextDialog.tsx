"use client";

import { useId, useRef, useState } from "react";
// ED-OGL-4: the sample's sheet and field look.
import { Dialog, FileInput } from "@ductura/ui";

import styles from "../../../../packages/app/src/host/editor/shell/ogl-dialog.module.css";
import { Foot, InfoBox, Note } from "../../../../packages/app/src/host/editor/shell/sample-parts";
import { importMessages as t } from "./messages.hr";
import { IMPORT_MAX_CHARS, isRefusal, isTextFile, prepareImport, type TextImport } from "./text-import";

type Props = {
  /** Called once with the validated import; the editor marks the inserted text as imported. */
  /** false, or the reason as text, when nothing was inserted: the dialog then stays open with an error instead of closing. */
  onImport: (result: TextImport) => boolean | string | void | Promise<boolean | string>;
  /** One more line under the note. */
  extraNote?: string;
  onClose: () => void;
  now?: () => Date;
};

/** Mount on opening. Nothing is inserted until the declaration is ticked. */
export function ImportTextDialog({ onImport, extraNote, onClose, now = () => new Date() }: Props) {
  const [text, setText] = useState("");
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);
  const running = useRef(false);
  /** Id of the latest file read or edit; an older read finishing later is ignored. */
  const latest = useRef(0);
  const fileId = useId();

  const words = text.trim() === "" ? 0 : text.trim().split(/\s+/u).length;

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (!isTextFile(file)) return setError(t.badFile);
    if (file.size > IMPORT_MAX_CHARS * 4) return setError(t.tooLarge);
    setError("");
    const mine = ++latest.current;
    setReading(true);
    try {
      const content = await file.text();
      if (mine === latest.current) setText(content);
    } catch {
      if (mine === latest.current) setError(t.badFile);
    } finally {
      if (mine === latest.current) setReading(false);
    }
  };
  const submit = async () => {
    if (reading || running.current) return;
    const result = prepareImport(text, declared, now());
    if (isRefusal(result)) return setError(t[result]);
    running.current = true;
    setImporting(true);
    setError("");
    let done;
    try {
      done = await onImport(result);
    } catch {
      return setError(t.failed);
    } finally {
      running.current = false;
      setImporting(false);
    }
    if (done === false || typeof done === "string") return setError(typeof done === "string" ? done : t.failed);
    onClose();
  };

  return (
    <Dialog open sheet title={t.title} onClose={onClose} error={error || undefined}>
      {/* The sample's order: infoBox (what is imported, how many words), the excerpt, the note, the footer. Paste and file are ours. */}
      <label className={styles.field}><span>{t.body}</span>
        <textarea disabled={importing} value={text} rows={8} placeholder={t.bodyHint} onChange={(event) => { latest.current += 1; setReading(false); setText(event.target.value); setError(""); }} /></label>
      <div className={styles.field}><span><label htmlFor={fileId}>{t.file}</label></span>
        <div><FileInput disabled={importing} id={fileId} accept=".txt,.md,text/plain,text/markdown"
          onChange={(event) => { void readFile(event.target.files?.[0]); event.target.value = ""; }} /></div></div>
      {words > 0 && <>
        <InfoBox title={t.body}><p>{t.words(words)}</p></InfoBox>
        <blockquote className={styles.excerpt}>{text.trim().slice(0, 550)}</blockquote>
      </>}
      <Note>{t.note}</Note>
      {extraNote ? <Note>{extraNote}</Note> : null}
      <label className={styles.check}>
        <input type="checkbox" disabled={importing} checked={declared} onChange={(event) => { setDeclared(event.target.checked); setError(""); }} />
        {t.declaration}</label>
      <Foot cancel={t.cancel} onCancel={onClose} label={importing ? t.importing : t.submit} icon="FileUp" onPrimary={() => void submit()} disabled={reading || importing} />
    </Dialog>
  );
}
