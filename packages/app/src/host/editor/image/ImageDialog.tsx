"use client";

// ED-OGL-21: "Umetni sliku" as in the sample paper (app.js uploadImage, tools.js putImage): the picture, "Opis i izvor ispod slike"
// (the caption, our `title`) and "Alternativni tekst" (our `alt`, only when the document schema carries it), then "Umetni".
import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { MAX_FIGURE_TEXT_CODE_POINTS, MAX_IMAGE_ALT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { checkFile } from "../../../../../../src/components/editor/rich/table-image/attachment.ts";
import { scaledSize } from "../../../../../../src/components/editor/rich/table-image/image-downscale.ts";
import styles from "../shell/ogl-dialog.module.css";
import { Foot } from "../shell/sample-parts";
import { fitsToDraw } from "./image-size.ts";
import { imageHostHr as t } from "./messages.hr.ts";

/** The preview is at most 200 px high; twice its width in the window is enough for a sharp picture. */
const PREVIEW_EDGE = 1000;

/**
 * Draws the picked file on the canvas (the page's policy blocks `blob:` addresses, so no object URL). A picture that is too large
 * or that the browser cannot read leaves the canvas hidden; the upload then says why.
 */
async function drawPreview(canvas: HTMLCanvasElement, file: File, closed: () => boolean): Promise<void> {
  if (checkFile(file) !== null || typeof createImageBitmap !== "function") return;
  try {
    // The size from a PNG or JPEG header decides before the whole picture is decoded; WebP has no reader here.
    if (file.type !== "image/webp" && !fitsToDraw(new Uint8Array(await file.arrayBuffer()))) return;
    if (closed()) return;
    const bitmap = await createImageBitmap(file);
    const context = closed() ? null : canvas.getContext("2d");
    if (context) {
      const size = scaledSize(bitmap.width, bitmap.height, PREVIEW_EDGE);
      canvas.width = size.width;
      canvas.height = size.height;
      context.drawImage(bitmap, 0, 0, size.width, size.height);
      canvas.hidden = false;
    }
    bitmap.close();
  } catch { /* unreadable picture: no preview */ }
}

export function ImageDialog({ file, withAlt, onInsert, onClose }: {
  file: File;
  /** False when the open document's image has no alternative text field: the field is then not offered. */
  withAlt: boolean;
  onInsert: (fields: { title: string; alt: string }) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const picture = useRef<HTMLCanvasElement>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const canvas = picture.current;
    if (!canvas) return;
    let closed = false;
    void drawPreview(canvas, file, () => closed);
    return () => { closed = true; canvas.hidden = true; };
  }, [file]);
  const submit = () => onInsert({ title: title.trim(), alt: alt.trim() });
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); submit(); } };
  return (
    <Dialog open sheet title={t.dialogTitle} onClose={onClose} initialFocus={first}>
      <canvas ref={picture} className={styles.exerciseImage} aria-hidden="true" data-image-preview="" hidden />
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
