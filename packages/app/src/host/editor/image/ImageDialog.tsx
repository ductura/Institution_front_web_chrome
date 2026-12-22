"use client";

// ED-OGL-21: "Umetni sliku" as in the sample paper (app.js uploadImage, tools.js putImage): the picture, "Opis i izvor ispod slike"
// (the caption, our `title`) and "Alternativni tekst" (our `alt`, only when the document schema carries it), then "Umetni".
import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { MAX_FIGURE_TEXT_CODE_POINTS, MAX_IMAGE_ALT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import styles from "../shell/ogl-dialog.module.css";
import { Foot } from "../shell/sample-parts";
import { imageHostHr as t } from "./messages.hr.ts";

export function ImageDialog({ file, withAlt, onInsert, onClose }: {
  file: File;
  /** False when the open document's image has no alternative text field: the field is then not offered. */
  withAlt: boolean;
  onInsert: (fields: { title: string; alt: string }) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (typeof URL.createObjectURL !== "function") return;
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  const submit = () => onInsert({ title: title.trim(), alt: alt.trim() });
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); submit(); } };
  return (
    <Dialog open sheet title={t.dialogTitle} onClose={onClose} initialFocus={first}>
      {url ? <img className={styles.exerciseImage} src={url} alt="" aria-hidden="true" data-image-preview="" /> : null}
      <label className={styles.field}><span>{t.captionField}</span>
        <input ref={first} type="text" value={title} maxLength={MAX_FIGURE_TEXT_CODE_POINTS} autoComplete="off" onChange={(event) => setTitle(event.target.value)} onKeyDown={onEnter} /></label>
      {withAlt ? (
        <label className={styles.field}><span>{t.altField}</span>
          <input type="text" value={alt} maxLength={MAX_IMAGE_ALT_CODE_POINTS} autoComplete="off" onChange={(event) => setAlt(event.target.value)} onKeyDown={onEnter} /></label>
      ) : null}
      <Foot cancel={t.cancel} onCancel={onClose} label={t.insertLabel} icon="Image" onPrimary={submit} />
    </Dialog>
  );
}
