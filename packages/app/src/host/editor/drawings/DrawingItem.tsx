"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: one drawing as everyone sees it (student, mentor): the title, the newest version with its
// preview image (from the exported image the version carries), the history of versions and the original to save.
import { Button, KeyValueList, Tag } from "@ductura/ui";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession } from "@/client/session-marks";
import { OglButton } from "../../../../../../src/components/editor/ogl-modal/OglModal";

import { drawable, previewImage, saveOriginal, type Save } from "./download";
import styles from "./drawings.module.css";
import { drawingsHr as t } from "./messages.hr";
import { latest, sizeHr, type Drawing, type Version } from "./model";
import type { BytesRead } from "./port";

export type ItemProps = {
  readonly drawing: Drawing;
  readonly file: (versionId: string) => Promise<BytesRead>;
  readonly preview: (versionId: string) => Promise<BytesRead>;
  readonly onSignedOut: () => void;
  /** The editor's window has the buttons of the ogledni rad; the mentor's page has those of the package. */
  readonly look: "editor" | "page";
  /** The student's "Nova verzija" while the work is open; absent elsewhere. */
  readonly action?: ReactNode;
  readonly save?: Save;
};

const momentHr = (iso: string): string => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso
    : new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" }).format(at);
};

function Action({ look, busy = false, expanded, onClick, children }: { look: ItemProps["look"]; busy?: boolean; expanded?: boolean; onClick: () => void; children: string }) {
  return look === "editor"
    ? <OglButton kind="soft" aria-busy={busy || undefined} aria-expanded={expanded} onClick={onClick}>{busy ? t.downloading : children}</OglButton>
    : <Button tone="secondary" size="small" busy={busy} busyLabel={t.downloading} aria-expanded={expanded} onClick={onClick}>{children}</Button>;
}

/** The preview of one version drawn on a canvas: the page's policy lets an <img> load only from our own address. */
function Preview({ drawing, version, preview, onSignedOut }: { drawing: Drawing; version: Version } & Pick<ItemProps, "preview" | "onSignedOut">) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "none" | "image">("loading");
  // The pages pass a new function on every render; the picture is read again only for another version.
  const signedOut = useRef(onSignedOut);
  useEffect(() => { signedOut.current = onSignedOut; }, [onSignedOut]);
  useEffect(() => {
    let live = true;
    const draw = async (): Promise<void> => {
      const read = await preview(version.versionId);
      if (read.kind === "signedOut") { if (live) signedOut.current(); return; }
      const image = await previewImage(read, version);
      if (!live) return;
      if (image === null) return setState("none");
      const bitmap = await createImageBitmap(image);
      try {
        const target = canvas.current;
        const context = target?.getContext("2d") ?? null;
        if (!live) return;
        if (target === null || context === null) return setState("none");
        target.width = bitmap.width;
        target.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
        setState("image");
      } finally {
        bitmap.close();
      }
    };
    setState("loading");
    draw().catch(() => { if (live) setState("none"); });
    return () => { live = false; };
  }, [preview, version]);
  return <>
    {state === "loading" && <p className={styles.message} role="status">{t.previewLoading}</p>}
    {state === "none" && <p className={styles.message} role="status">{t.previewNone}</p>}
    <canvas ref={canvas} className={styles.picture} hidden={state !== "image"} role="img" aria-label={t.previewAlt(drawing.title, version.version)} />
  </>;
}

export function DrawingItem({ drawing, file, preview, onSignedOut, look, action, save }: ItemProps) {
  const newest = latest(drawing);
  // One picture at a time: under the newest version ("newest") or under a version of the history (its id).
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [owner] = useState(() => currentSession(browserMarkStore()));
  const pending = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => pending.current?.(), [drawing, file]);
  const download = async (v: Version) => {
    if (busy !== null || pending.current !== null) return;
    const watch = watchSessionEnd(owner, () => stop());
    function stop() {
      if (pending.current !== stop) return;
      pending.current = null;
      watch.close();
      window.removeEventListener("pagehide", stop);
      setBusy(null);
    }
    pending.current = stop;
    window.addEventListener("pagehide", stop);
    const current = () => pending.current === stop && !watch.ended() && owner?.tag === currentSession(browserMarkStore())?.tag;
    try {
      if (!current()) return;
      setBusy(v.versionId);
      setNote(null);
      const read = await file(v.versionId);
      if (!current()) return;
      const outcome = await saveOriginal(read, v, save, current);
      if (!current()) return;
      if (outcome === "signedOut") return onSignedOut();
      if (outcome === "mismatch") setNote(t.downloadMismatch);
      else if (outcome === "failed") setNote(t.downloadFailed);
    } finally {
      stop();
    }
  };
  const history = [...drawing.versions].sort((a, b) => b.version - a.version);
  const version = (v: Version, place: string, extra?: ReactNode) => <>
    <div className={styles.actions}>
      {drawable(v) && <Action look={look} expanded={shown === place} onClick={() => setShown(shown === place ? null : place)}>{shown === place ? t.hidePreview : t.showPreview}</Action>}
      <Action look={look} busy={busy === v.versionId} onClick={() => void download(v)}>{t.download}</Action>
      {extra}
    </div>
    {!drawable(v) && <p className={styles.message}>{t.previewNone}</p>}
    {shown === place && <Preview drawing={drawing} version={v} preview={preview} onSignedOut={onSignedOut} />}
  </>;
  return (
    <li className={styles.item} data-work-drawing={drawing.drawingId}>
      <p className={styles.head}><strong>{drawing.title}</strong> <Tag>{t.versions(drawing.versions.length)}</Tag></p>
      <p className={styles.meta}>{t.versionLabel(newest.version)}, {newest.file.fileName}, {sizeHr(newest.file.byteSize)}, {momentHr(newest.createdAt)}</p>
      {version(newest, "newest", action)}
      {note !== null && <p className={styles.message} role="alert">{note}</p>}
      <details className={styles.history}>
        <summary>{t.history}</summary>
        <ul className={styles.versions} aria-label={`${t.history}: ${drawing.title}`}>
          {history.map((v) => (
            <li key={v.versionId} className={styles.version} data-work-drawing-version={v.version}>
              <p className={styles.head}><strong>{t.versionLabel(v.version)}</strong>{v.version === newest.version ? <> <Tag>{t.latest}</Tag></> : null}</p>
              <KeyValueList items={[
                { id: "note", label: t.form.summary, value: v.summary ?? t.noNote },
                { id: "file", label: t.original, value: `${v.file.fileName}, ${sizeHr(v.file.byteSize)}` },
                { id: "at", label: t.addedAt, value: momentHr(v.createdAt) },
                { id: "sha", label: t.fingerprint, value: <code>{v.file.sha256}</code> },
              ]} />
              {version(v, v.versionId)}
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
