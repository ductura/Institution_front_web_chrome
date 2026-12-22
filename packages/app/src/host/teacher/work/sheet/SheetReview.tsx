"use client";

// WEB-V14-SHEET-SUBMIT: the teacher reads a spreadsheet work (grid, read only). `SheetOrWork` is the branch the
// teacher's work page makes by kind: a spreadsheet opens here, any other work keeps the existing page (`fallback`),
// which shows its own 401/404/unavailable. The existing page is shown at once and stays until the kind is known.
import { useEffect, useState, type ReactNode } from "react";

import { Button, Select } from "@ductura/ui";
import { useRevisionPlayback } from "../../../shared/revision-playback/useRevisionPlayback";
import { versionText as v } from "../../../shared/revision-playback/messages.hr";
import { goToSignIn } from "../../../../../../../src/client/api.ts";
import { appHref } from "../../../../../../../src/components/shell/nav.ts";
import { useHost } from "../../../context";
import { SheetGrid } from "../../../editor/sheet/SheetGrid.tsx";
import { sheetReviewText as t } from "./messages.hr.ts";
import { renderBelow, type BelowReader } from "../below-reader.ts";
import { readSheetRevision, readSheetReview, type SheetRead } from "./read.ts";

const noop = () => undefined;

export function SheetOrWork({ documentId, path, fallback, below, read = readSheetReview }: {
  documentId: string; path: string; fallback: ReactNode; below?: BelowReader; read?: (documentId: string) => Promise<SheetRead>;
}) {
  const { base } = useHost();
  const [loaded, setAnswer] = useState<{ documentId: string; value: SheetRead } | null>(null);
  const answer = loaded?.documentId === documentId ? loaded.value : null;
  const [shown, setShown] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setAnswer(null);
    void read(documentId).then((value) => { if (live) setAnswer({documentId, value}); });
    return () => { live = false; };
  }, [documentId, read, attempt]);
  const kind = answer?.kind;
  useEffect(() => { if (kind === "signedOut") goToSignIn(appHref(base, path)); }, [kind, base, path]);

  if (answer === null || answer.kind === "text" || answer.kind === "unknown" || answer.kind === "signedOut" || answer.kind === "notFound") return <>{fallback}</>;
  return (
    <div className="page">
      <h1>{t.title}</h1>
      <p role="note">{t.readOnly}</p>
      {answer.kind === "sheet" ? <SheetVersions key={documentId} documentId={documentId} latest={answer} path={path} onShown={setShown} /> :
      <SheetGrid state="error" document={null}
        onChange={noop} onRetry={() => setAttempt((n) => n + 1)} readOnly />}
      {renderBelow(below, shown)}
    </div>
  );
}

export function SheetVersions({ documentId, latest, path, onShown }: {
  documentId: string; latest: Extract<SheetRead, {kind: "sheet"}>; path: string;
  /** The revision on screen; null while none is. */
  onShown?: (revision: number | null) => void;
}) {
  const { base } = useHost();
  const revisions = latest.revisions ?? [latest.revision];
  const [shown, setShown] = useState(latest.revision);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ revision: number; result: SheetRead } | null>(null);
  useEffect(() => {
    if (shown === latest.revision) return;
    let live = true;
    setLoaded(null);
    void readSheetRevision(documentId, shown).then(result => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(appHref(base, path));
      setLoaded({ revision: shown, result });
    });
    return () => { live = false; };
  }, [documentId, shown, latest.revision, attempt, base, path]);
  const frame = shown === latest.revision ? latest : loaded?.revision === shown ? loaded.result : null;
  const state = frame === null ? "loading" : frame.kind === "sheet" ? "ready" : "error";
  const onScreen = state === "ready" ? shown : null;
  useEffect(() => { onShown?.(onScreen); return () => onShown?.(null); }, [onShown, onScreen]);
  const playback = useRevisionPlayback(revisions, shown, state, setShown);
  return (
    <>
      {revisions.length > 1 && <section aria-label={v.saved}>
        <Select label={v.label} value={String(shown)} options={revisions.map(n => ({value: String(n), label: String(n)}))}
          onChange={event => { playback.pause(); setShown(Number(event.target.value)); }} />
        <Button onClick={playback.toggle} disabled={!playback.playing && state !== "ready"}>
          {playback.playing ? v.pause : v.play}
        </Button>
        {latest.more && <p role="note">{v.partial}</p>}
      </section>}
      {state === "ready" && <p>{t.revision.replace("{n}", String(shown))}</p>}
      <SheetGrid key={shown} state={state} document={frame?.kind === "sheet" ? frame.document : null}
        onChange={noop} onRetry={() => setAttempt(n => n + 1)} readOnly />
    </>
  );
}
