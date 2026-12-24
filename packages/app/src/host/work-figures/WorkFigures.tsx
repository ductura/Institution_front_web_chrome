"use client";

// PRIKAZ-RADA-WEB-STUDENT and RIT-1 (D-334): what the teacher sees about how the work came about, for its student, from
// the same components and the same routes: the sessions with speed, pauses and rhythm ("Kako je rad nastao"), the raw
// rhythm and, on a submitted work, the facts column. The student sees the figures the teacher sees (PRODUCT §5 rule 5).
import { useEffect, useState } from "react";

import { fetchProcessSummary, type SummaryOutcome } from "../../../../../src/client/process-summary.ts";

import ProcessTimeline from "../teacher/n06/ProcessTimeline";
import WorkFacts from "../teacher/n06/WorkFacts";
import RhythmSection from "../teacher/review/rhythm/RhythmSection";
import styles from "./figures.module.css";
import { workFiguresHr } from "./messages.hr";

const ALWAYS = (): boolean => true;

/** One read of the summary for everything below it; null until the server answers. */
function useSummary(documentId: string): SummaryOutcome | null {
  const [read, setRead] = useState<{ id: string; outcome: SummaryOutcome } | null>(null);
  useEffect(() => {
    let live = true;
    void fetchProcessSummary(documentId).then((outcome) => { if (live) setRead({ id: documentId, outcome }); });
    return () => { live = false; };
  }, [documentId]);
  return read?.id === documentId ? read.outcome : null;
}

/** How the submitted work came about. */
export function SubmittedFigures({ documentId, submittedAt, replayHref }: { documentId: string; submittedAt: string; replayHref: string }) {
  const summary = useSummary(documentId);
  return <>
    <div className={styles.figures}><ProcessTimeline plain replayOrigin="submitted" documentId={documentId} summary={summary} replayHref={replayHref} /></div>
    <div className={styles.figures}><RhythmSection plain documentId={documentId} /></div>
    <section className={styles.facts} aria-label={workFiguresHr.facts}>
      {/* The student has no page that compares versions; the teacher's link to it is left out. */}
      <WorkFacts documentId={documentId} current={ALWAYS} summary={summary}
        submittedAt={submittedAt} replayHref={replayHref} compareHref={null} />
    </section>
  </>;
}

/** The same figures while the work is written, in the window "Što se bilježi": the teacher sees them then too. */
export function DraftFigures({ documentId, replayHref }: { documentId: string; replayHref: string | null }) {
  const summary = useSummary(documentId);
  return <div className={styles.figures}>
    <ProcessTimeline plain replayOrigin="work" documentId={documentId} summary={summary} replayHref={replayHref} />
    <RhythmSection plain documentId={documentId} />
  </div>;
}
