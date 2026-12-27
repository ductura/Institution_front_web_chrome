"use client";

// ED-OGL-21: "Umetni sliku" as in the sample paper (app.js uploadImage, tools.js putImage): the picture, "Opis i izvor ispod slike"
// (the caption, our `title`), then "Umetni". The sample's "Alternativni tekst" waits until the server accepts `alt` on an image.
import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { MAX_FIGURE_TEXT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import type { AttachmentUsage } from "../../../../../../src/client/work-attachments.ts";
import { checkFile, type Ready } from "../../../../../../src/components/editor/rich/table-image/attachment.ts";
import { scaledSize, type ImageIO } from "../../../../../../src/components/editor/rich/table-image/image-downscale.ts";
import styles from "../shell/ogl-dialog.module.css";
import { Foot } from "../shell/sample-parts";
import { fitsToDraw } from "./image-size.ts";
import { ImageSpace } from "./ImageSpace";
import spaceStyles from "./ImageSpace.module.css";
import { imageHostHr as t } from "./messages.hr.ts";
import { useImageSpace } from "./use-image-space";

/** The preview is at most 200 px high; twice its width in the window is enough for a sharp picture. */
const PREVIEW_EDGE = 1000;

/**
 * Draws the picked file on the canvas (the page's policy allows pictures only from its own address, so no object URL). A picture that is too large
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

/** SL-1: where the room for pictures is read, and the hashes of the pictures already in the text. */
export type SpaceSource = { read: () => Promise<AttachmentUsage | null>; held: () => ReadonlySet<string>; io?: ImageIO };

export function ImageDialog({ file, initialTitle = "", space, onInsert, onClose }: {
  file: File;
  /** What the student already wrote as the caption (ED-POB-92). */
  initialTitle?: string;
  space?: SpaceSource;
  /** `ready`: the bytes already prepared, whose size the dialog showed. */
  onInsert: (title: string, ready?: Ready) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const picture = useRef<HTMLCanvasElement>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const canvas = picture.current;
    if (!canvas) return;
    let closed = false;
    void drawPreview(canvas, file, () => closed);
    return () => { closed = true; canvas.hidden = true; };
  }, [file]);
  const room = useImageSpace(file, space);
  const refused = room !== null && room.verdict.send === null;
  const submit = () => {
    if (refused) return;
    const ready = room?.verdict.send;
    if (ready) onInsert(title.trim(), ready);
    else onInsert(title.trim());
  };
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); submit(); } };
  return (
    <Dialog open sheet title={t.dialogTitle} onClose={onClose} initialFocus={first}>
      <canvas ref={picture} className={`${styles.exerciseImage} ${spaceStyles.preview}`} aria-hidden="true" data-image-preview="" hidden />
      <label className={styles.field}><span>{t.captionField}</span>
        <input ref={first} type="text" value={title} maxLength={MAX_FIGURE_TEXT_CODE_POINTS} autoComplete="off" onChange={(event) => setTitle(event.target.value)} onKeyDown={onEnter} /></label>
      {room ? <ImageSpace usage={room.usage} state={room.verdict.state} text={room.verdict.text} /> : null}
      <Foot cancel={t.cancel} onCancel={onClose} label={room?.verdict.smaller ? t.insertSmaller : t.insertLabel} icon="Image" disabled={refused} onPrimary={submit} />
    </Dialog>
  );
}
