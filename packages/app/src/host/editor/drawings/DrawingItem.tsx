"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: one drawing as everyone sees it (student, mentor): the title, the newest version with its
// preview image (from the exported image the version carries), the history of versions and the original to save.
import { ActionRow, Button, KeyValueList, Tag } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { previewImage, saveOriginal, type Save } from "./download";
import styles from "./drawings.module.css";
import { drawingsHr as t } from "./messages.hr";
import { latest, sizeHr, type Drawing, type Version } from "./model";
import type { BytesRead } from "./port";

export type ItemProps = {
  readonly drawing: Drawing;
  readonly file: (versionId: string) => Promise<BytesRead>;
  readonly preview: (versionId: string) => Promise<BytesRead>;
  readonly onSignedOut: () => void;
  /** The student's "Nova verzija" while the work is open; absent elsewhere. */
  readonly action?: ReactNode;
  readonly save?: Save;
};

const momentHr = (iso: string): string => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso
    : new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" }).format(at);
};

/** The preview of one version: drawn on a canvas when the browser can, otherwise a plain sentence. */
function Preview({ drawing, version, preview, onSignedOut }: { drawing: Drawing; version: Version } & Pick<ItemProps, "preview" | "onSignedOut">) {
  const [state, setState] = useState<"loading" | "drawn" | "none">("loading");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    setState("loading");
    const show = async () => {
      const read = await preview(version.versionId);
      if (read.kind === "signedOut") { if (live) onSignedOut(); return; }
      const image = await previewImage(read);
      if (image === null) { if (live) setState("none"); return; }
      const bitmap = await createImageBitmap(image);
      const target = canvas.current;
      const context = live ? target?.getContext("2d") : null;
      if (target && context) {
        target.width = bitmap.width;
        target.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
      }
      bitmap.close();
      if (live) setState(context ? "drawn" : "none");
    };
    show().catch(() => { if (live) setState("none"); });
    return () => { live = false; };
  }, [preview, version.versionId, onSignedOut]);
  return <>
    {state === "loading" && <p className="meta" role="status">{t.previewLoading}</p>}
    {state === "none" && <p className="note">{t.previewNone}</p>}
    <canvas ref={canvas} className={styles.picture} hidden={state !== "drawn"} role="img" aria-label={t.previewAlt(drawing.title, version.version)} />
  </>;
}

export function DrawingItem({ drawing, file, preview, onSignedOut, action, save }: ItemProps) {
  const newest = latest(drawing);
  const [shown, setShown] = useState<Version | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const historyId = useId();
  const download = async (v: Version) => {
    if (busy !== null) return;
    setBusy(v.versionId);
    setNote(null);
    const outcome = await saveOriginal(await file(v.versionId), save);
    setBusy(null);
    if (outcome === "signedOut") return onSignedOut();
    if (outcome === "mismatch") setNote(t.downloadMismatch);
    else if (outcome === "failed") setNote(t.downloadFailed);
  };
  const history = [...drawing.versions].sort((a, b) => b.version - a.version);
  return (
    <li className={styles.item} data-work-drawing={drawing.drawingId}>
      <p><strong>{drawing.title}</strong> <Tag>{t.versions(drawing.versions.length)}</Tag></p>
      <p className="meta">{t.versionLabel(newest.version)} · {newest.file.fileName} · {sizeHr(newest.file.byteSize)} · {momentHr(newest.createdAt)}</p>
      {shown === null
        ? <ActionRow><Button tone="secondary" size="small" onClick={() => setShown(newest)}>{t.showPreview}</Button></ActionRow>
        : <>
          <Preview drawing={drawing} version={shown} preview={preview} onSignedOut={onSignedOut} />
          <ActionRow><Button tone="quiet" size="small" onClick={() => setShown(null)}>{t.hidePreview}</Button></ActionRow>
        </>}
      <ActionRow>
        <Button tone="quiet" size="small" aria-expanded={open} aria-controls={historyId} onClick={() => setOpen(!open)}>{t.history}</Button>
      </ActionRow>
      <ul id={historyId} className={open ? styles.history : undefined} hidden={!open} aria-label={`${t.history}: ${drawing.title}`}>
          {history.map((v) => (
            <li key={v.versionId} className={styles.item} data-work-drawing-version={v.version}>
              <p><strong>{t.versionLabel(v.version)}</strong>{v.version === newest.version ? <> <Tag>{t.latest}</Tag></> : null}</p>
              <KeyValueList items={[
                { id: "note", label: t.form.summary, value: v.summary ?? t.noNote },
                { id: "file", label: t.original, value: `${v.file.fileName} · ${sizeHr(v.file.byteSize)}` },
                { id: "at", label: t.addedAt, value: momentHr(v.createdAt) },
                { id: "sha", label: t.fingerprint, value: <code>{v.file.sha256}</code> },
              ]} />
              <ActionRow>
                <Button tone="secondary" size="small" onClick={() => setShown(v)}>{t.showPreview}</Button>
                <Button tone="secondary" size="small" busy={busy === v.versionId} busyLabel={t.downloading} onClick={() => void download(v)}>{t.download}</Button>
              </ActionRow>
            </li>
          ))}
      </ul>
      <ActionRow>
        <Button tone="secondary" size="small" busy={busy === newest.versionId} busyLabel={t.downloading} onClick={() => void download(newest)}>{t.download}</Button>
        {action}
      </ActionRow>
      {note !== null && <p className="meta" role="alert">{note}</p>}
    </li>
  );
}
