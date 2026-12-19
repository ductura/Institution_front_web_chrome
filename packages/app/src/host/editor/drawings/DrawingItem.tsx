"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: one drawing as everyone sees it (student, mentor): the title, the newest version with its
// preview image (from the exported image the version carries), the history of versions and the original to save.
import { ActionRow, Button, Details, KeyValueList, Tag } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { previewUrl, saveOriginal, type Save } from "./download";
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

/** The preview of one version: an image when the browser can show it, otherwise a plain sentence. */
function Preview({ drawing, version, preview, onSignedOut }: { drawing: Drawing; version: Version } & Pick<ItemProps, "preview" | "onSignedOut">) {
  const [state, setState] = useState<{ readonly kind: "loading" } | { readonly kind: "none" } | { readonly kind: "image"; readonly url: string }>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    void preview(version.versionId).then(async (read) => {
      if (read.kind === "signedOut") { if (live) onSignedOut(); return; }
      const url = await previewUrl(read);
      if (live) setState(url === null ? { kind: "none" } : { kind: "image", url });
    });
    return () => { live = false; };
  }, [preview, version.versionId, onSignedOut]);
  if (state.kind === "loading") return <p className="meta" role="status">{t.previewLoading}</p>;
  if (state.kind === "none") return <p className="note">{t.previewNone}</p>;
  return <img src={state.url} alt={t.previewAlt(drawing.title, version.version)} style={{ maxWidth: "100%" }} />;
}

export function DrawingItem({ drawing, file, preview, onSignedOut, action, save }: ItemProps) {
  const newest = latest(drawing);
  const [shown, setShown] = useState<Version | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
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
    <li data-work-drawing={drawing.drawingId}>
      <p><strong>{drawing.title}</strong> <Tag>{t.versions(drawing.versions.length)}</Tag></p>
      <p className="meta">{t.versionLabel(newest.version)} · {newest.file.fileName} · {sizeHr(newest.file.byteSize)} · {momentHr(newest.createdAt)}</p>
      {shown === null
        ? <Button tone="secondary" size="small" onClick={() => setShown(newest)}>{t.showPreview}</Button>
        : <Preview drawing={drawing} version={shown} preview={preview} onSignedOut={onSignedOut} />}
      <Details summary={t.history}>
        <ul aria-label={`${t.history}: ${drawing.title}`}>
          {history.map((v) => (
            <li key={v.versionId} data-work-drawing-version={v.version}>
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
      </Details>
      <ActionRow>
        <Button tone="secondary" size="small" busy={busy === newest.versionId} busyLabel={t.downloading} onClick={() => void download(newest)}>{t.download}</Button>
        {action}
      </ActionRow>
      {note !== null && <p className="meta" role="alert">{note}</p>}
    </li>
  );
}
