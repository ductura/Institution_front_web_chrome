"use client";

import { useRef, useState } from "react";
// ED-OGL-4: the sample's sheet and field look.
import { Button, Dialog } from "@ductura/ui";

import styles from "../../../../packages/app/src/host/editor/shell/ogl-dialog.module.css";
import { importMessages as t } from "./messages.hr";
import { IMPORT_MAX_CHARS, isRefusal, isTextFile, prepareImport, type TextImport } from "./text-import";

type Props = {
  /** Called once with the validated import; the editor marks the inserted text as imported. */
  /** Return false when nothing was inserted: the dialog then stays open with an error instead of closing. */
  onImport: (result: TextImport) => boolean | void;
  onClose: () => void;
  now?: () => Date;
};

/** Mount on opening. Nothing is inserted until the declaration is ticked. */
export function ImportTextDialog({ onImport, onClose, now = () => new Date() }: Props) {
  const [text, setText] = useState("");
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  /** Id of the latest file read or edit; an older read finishing later is ignored. */
  const latest = useRef(0);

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
  const submit = () => {
    if (reading) return;
    const result = prepareImport(text, declared, now());
    if (isRefusal(result)) return setError(t[result]);
    if (onImport(result) === false) return setError(t.failed);
    onClose();
  };

  return (
    <Dialog open sheet title={t.title} onClose={onClose} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button disabled={reading} onClick={submit}>{t.submit}</Button>
    </>}>
      <p className={styles.note}>{t.note}</p>
      <label className={styles.field}><span>{t.body}</span>
        <textarea value={text} rows={8} onChange={(event) => { latest.current += 1; setReading(false); setText(event.target.value); setError(""); }} />
        <small className={styles.note}>{t.bodyHint}</small></label>
      <label className={styles.field}><span>{t.file}</span>
        <input type="file" accept=".txt,.md,text/plain,text/markdown"
          onChange={(event) => { void readFile(event.target.files?.[0]); event.target.value = ""; }} /></label>
      <label className={styles.check}>
        <input type="checkbox" checked={declared} onChange={(event) => { setDeclared(event.target.checked); setError(""); }} />
        <span>{t.declaration}</span></label>
      <p role="alert" className={styles.error}>{error}</p>
    </Dialog>
  );
}
