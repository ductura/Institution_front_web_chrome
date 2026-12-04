"use client";

// ED-15 (NF2-P8): the mentor's requested proofs. ED-CIJELI: drawn as the prototype's card (sources2.js 69, srcTop)
// under the scope switch of Izvori, only while a request waits; "Pokaži" goes to the citation, "Priloži" opens the capture.
import { Button } from "@ductura/ui";
import { useCallback, useContext, useEffect, useState } from "react";

import { SourceExtrasContext } from "@/components/editor/sources/panel/source-extras";
import { liveRequests, openRows, type RequestsRead } from "./proof-requests";
import { liveRecommended, type RecommendedRead } from "./recommended-sources";
import { proofRequestsHr as t, recommendedSourcesHr as r12 } from "./messages.hr";
import styles from "./ProofRequests.module.css";

type Source = { readonly id: string; readonly label: string };

export function ProofRequestsView({ read, sources, now, onRetry }: { read: RequestsRead; sources: readonly Source[]; now: number; onRetry: () => void }) {
  const extras = useContext(SourceExtrasContext);
  if (read.kind === "loading") return null;
  if (read.kind === "unavailable") return <div className={styles.card} role="alert" data-proof-requests>
    <b>{t.title}</b>
    <p>{t.error}</p>
    <Button tone="quiet" onClick={onRetry}>{t.retry}</Button>
  </div>;
  const rows = openRows(read.requests, sources, now);
  // As the prototype: nothing to show for the student while nothing waits.
  if (rows.length === 0) return null;
  return <div className={styles.card} data-proof-requests>
    <b>{t.title}</b>
    <p>{t.open(rows.length, read.requests.length - rows.length)}</p>
    {rows.map((r) => <div key={r.id} className={styles.rph}>
      <span className={styles.what}>
        <b>{t.label(r.label)}</b>
        {r.instruction !== "" && <span>{r.instruction}</span>}
        {r.due !== "" && <span>{r.overdue ? t.overdue(r.due) : t.due(r.due)}</span>}
      </span>
      {extras.show && r.label !== null && <Button tone="quiet" aria-label={`${t.show}: ${r.label}`} onClick={() => { extras.show?.(r.sourceId, ""); }}>{t.show}</Button>}
      {extras.attach && r.label !== null && <Button tone="quiet" aria-label={`${t.attach}: ${r.label}`} onClick={() => extras.attach?.(r.sourceId)}>{t.attach}</Button>}
    </div>)}
  </div>;
}

export function ProofRequests({ assignmentId, sources, read = liveRequests }: {
  assignmentId: string;
  sources: readonly Source[];
  read?: (assignmentId: string) => Promise<RequestsRead>;
}) {
  const [state, setState] = useState<RequestsRead>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    void read(assignmentId).then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, [assignmentId, read, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return <ProofRequestsView read={state} sources={sources} now={Date.now()} onRetry={retry} />;
}

export function RecommendedSourcesView({ read, onRetry }: { read: RecommendedRead; onRetry: () => void }) {
  return <section aria-label={r12.title} data-recommended-sources>
    <strong>{r12.title}</strong>
    {read.kind === "loading" ? <p role="status">{r12.loading}</p>
      : read.kind === "signedOut" ? <p role="alert">{r12.signedOut}</p>
      : read.kind === "unavailable" ? <div role="alert">
        <p><b>{r12.error}</b></p>
        <Button tone="quiet" onClick={onRetry}>{r12.retry}</Button>
      </div>
      : read.sources.length === 0 ? <p>{r12.none}</p>
      : <>
        <ul className={styles.list}>
          {read.sources.map((s) => <li key={s.id} className={styles.item}>
            <b>{s.label}</b>
            {s.title !== "" && s.title !== s.label && <span>{s.title}</span>}
            <small>{s.requirement === "required" ? r12.required : r12.recommended}</small>
          </li>)}
        </ul>
        <p><small>{r12.only}</small></p>
      </>}
  </section>;
}

export function RecommendedSources({ assignmentId, read = liveRecommended }: {
  assignmentId: string;
  read?: (assignmentId: string) => Promise<RecommendedRead>;
}) {
  const [state, setState] = useState<RecommendedRead>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    void read(assignmentId).then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, [assignmentId, read, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return <RecommendedSourcesView read={state} onRetry={retry} />;
}
