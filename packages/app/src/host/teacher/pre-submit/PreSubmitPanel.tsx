"use client";

import { Button, LinkArrow } from "@ductura/ui";
import { useEffect, useState } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { StateBlock, WorkPanel, workPageStyles as styles } from "../../shared/work-page/WorkPage";
import { readSubmittedVersion, type SubmittedRead } from "./read";
import { useRegion } from "../../settings/region/use-region";
import { adviceFor, fallbackText, placesFromRead, preSubmit, type Fallback, type Places } from "./model";
import { preSubmitMessages as text } from "./messages.hr";

/** The submitted revision of one work, read once through the teacher route (NAS-R20); null until it is read. */
function useSubmittedVersion(documentId: string | undefined, revision: number | undefined): SubmittedRead | null {
  const [result, setResult] = useState<SubmittedRead | null>(null);
  useEffect(() => {
    if (documentId === undefined || revision === undefined) return;
    let active = true;
    setResult(null);
    void readSubmittedVersion(documentId, revision).then((next) => { if (active) setResult(next); });
    return () => { active = false; };
  }, [documentId, revision]);
  return documentId === undefined || revision === undefined ? null : result;
}

/** N-07 `pp-h`: what the student saw before submitting (prototype `beforePanel`). Read-only; the full summary is one link away. */
export function PreSubmitPanel({ outcome, summaryHref, onReload, documentId, revision }: {
  outcome: SummaryOutcome | null; summaryHref: string; onReload: () => void; documentId?: string; revision?: number;
}) {
  const region = useRegion("hr");
  const submitted = useSubmittedVersion(documentId, revision);
  const places: Places = documentId === undefined || revision === undefined ? { kind: "unavailable" } : placesFromRead(submitted);
  const advice = submitted?.kind === "document" ? adviceFor(submitted.document) : [];
  const body = outcome?.kind === "ok" ? preSubmit(outcome.summary, region) : null;
  return (
    <WorkPanel id="pp-h" title={text.title} level={2} busy={outcome === null}>
      {outcome === null && <p className="note" role="status">{text.loading}</p>}
      {outcome !== null && body === null && (
        <>
          <p className="note" role="alert">{text.error}</p>
          <div className={styles.acts}><Button tone="secondary" onClick={onReload}>{text.retry}</Button></div>
        </>
      )}
      {body !== null && (
        <>
          <p className="note">{text.intro}</p>
          {advice.length > 0 && (
            <StateBlock title={text.adviceHeading}><ul className={styles.places}>{advice.map((a) => <li key={a}>{text.advice[a]}</li>)}</ul></StateBlock>
          )}
          <StateBlock title={text.placesHeading}><PlacesView places={places} /></StateBlock>
          <StateBlock title={text.pastedHeading}>
            {body.pasted.none !== null ? <span>{body.pasted.none}</span>
              : <ul className={styles.places}>{body.pasted.rows.map((row, i) => <li key={i}>{row}</li>)}</ul>}
            {body.pasted.basis !== null && <p className="meta">{body.pasted.basis}</p>}
          </StateBlock>
          <StateBlock title={text.formHeading}><span>{body.form}</span></StateBlock>
        </>
      )}
      <a href={summaryHref}>{text.fullSummary}<LinkArrow /></a>
    </WorkPanel>
  );
}

export function PlacesView({ places }: { places: Places }) {
  if (places.kind === "places") return <ul className={styles.places}>{places.rows.map((row, i) => <li key={i}>{row}</li>)}</ul>;
  return <span>{places.kind === "loading" ? text.placesLoading : places.kind === "none" ? text.placesNone : text.placesUnavailable}</span>;
}

/** N-07 `po-h` variant "nedovrseno": the state the server returns, else an explicit "nedostupno". */
export function FallbackPanel({ fallback }: { fallback: Fallback }) {
  const region = useRegion("hr");
  const { title, body } = fallbackText(fallback, region);
  return (
    <WorkPanel id="po-h" title={title ?? text.fallbackUnavailableTitle} level={2}>
      <p className="note" role="status">{body}</p>
    </WorkPanel>
  );
}
