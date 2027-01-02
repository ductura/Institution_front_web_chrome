"use client";

// R-11: the drawings of the work as they stood at the shown change, and all their versions in order.
import { Button } from "@ductura/ui";
import { useCallback, useMemo } from "react";

import { drawable, previewImage } from "../../editor/drawings/download";
import { liveMentorPort } from "../../editor/drawings/port";
import drawings from "../../editor/drawings/drawings.module.css";
import { BlobPicture } from "../../shared/blob-picture/BlobPicture";
import { versionsAt, type DrawingsRead, type PlacedVersion } from "./drawing-versions";
import { drawingVersionsMessages as t } from "./drawing-versions.messages.hr";
import css from "./DrawingVersions.module.css";

function Picture({ version }: { version: PlacedVersion }) {
  const read = useCallback(async () => previewImage(await liveMentorPort().preview(version.versionId), version), [version]);
  if (!drawable(version)) return <p>{t.noPicture}</p>;
  return <BlobPicture read={read} alt={t.alt(version.title, version.version)} className={drawings.picture} loading={t.loading} none={t.noPicture} />;
}

const placeOf = ({ after }: PlacedVersion) => after === null ? t.unplaced : after === 0 ? t.before : t.after(after);

/** In the replay window: the drawings as they stood at change `n`. Their pictures are read only once the reader opens the part. */
export function DrawingsNow({ versions, n, open, onToggle }: { versions: readonly PlacedVersion[]; n: number; open: boolean; onToggle: (open: boolean) => void }) {
  const shown = useMemo(() => versionsAt(versions, n), [versions, n]);
  return <details className={css.now} open={open} onToggle={(event) => onToggle(event.currentTarget.open)} data-drawings-now="">
    <summary>{t.now(shown.length)}</summary>
    {shown.length === 0 ? <p>{t.none}</p> : <ul className={css.list}>{shown.map((version) => (
      <li key={version.drawingId} data-drawing-version={version.version}>
        <p><strong>{t.version(version.title, version.version)}</strong></p>
        {version.summary !== null && <p>{version.summary}</p>}
        {open && <Picture key={version.versionId} version={version} />}
      </li>
    ))}</ul>}
  </details>;
}

/** Under the replay: every version in order, each with the way to its change. */
export function DrawingVersions({ read, versions, n, onOpen, onRetry }: {
  read: DrawingsRead; versions: readonly PlacedVersion[]; n: number;
  onOpen: (from: HTMLElement, change: number) => void; onRetry: () => void;
}) {
  if (read.kind === "failed") return <div className={css.body}><p role="alert">{t.failed}</p><Button tone="secondary" size="small" onClick={onRetry}>{t.retry}</Button></div>;
  return <div className={css.body}>
    <p>{t.intro}</p>
    <ol className={css.list}>{versions.map((version) => (
      <li key={version.versionId} className={css.row}>
        <span>{t.version(version.title, version.version)}. {placeOf(version)}</span>
        {version.after !== null && version.after > 0 && <Button tone="secondary" size="small" aria-current={version.after === n ? "true" : undefined}
          onClick={(event) => onOpen(event.currentTarget, version.after!)}>{t.open(version.after)}</Button>}
      </li>
    ))}</ol>
    <p>{t.place}</p>
  </div>;
}
