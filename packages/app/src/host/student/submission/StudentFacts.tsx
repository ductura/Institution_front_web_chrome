"use client";

// PRIKAZ-RADA-WEB-STUDENT: the teacher's facts column on the student's submitted work, from the same routes the
// teacher's view reads (projection.process-summary.post, work.versions.get and work.origin-thresholds-second.get), so the
// student sees what the teacher sees (P-1 2.2). The whole course of the work is in "Reprodukcija".
import { useEffect, useState } from "react";

import { fetchProcessSummary, type SummaryOutcome } from "../../../../../../src/client/process-summary.ts";

import WorkFacts from "../../teacher/n06/WorkFacts";
import styles from "./facts.module.css";
import { submittedWorkHr } from "./submitted-work.messages.hr";

const ALWAYS = (): boolean => true;

/** How the submitted work came about. */
export function SubmittedOrigin({ documentId, submittedAt, replayHref }: { documentId: string; submittedAt: string; replayHref: string }) {
  const [read, setRead] = useState<{ id: string; outcome: SummaryOutcome } | null>(null);
  useEffect(() => {
    let live = true;
    void fetchProcessSummary(documentId).then((outcome) => { if (live) setRead({ id: documentId, outcome }); });
    return () => { live = false; };
  }, [documentId]);
  return (
    <section className={styles.facts} aria-label={submittedWorkHr.factsColumn}>
      {/* The student has no page that compares versions; the teacher's link to it is left out. */}
      <WorkFacts documentId={documentId} current={ALWAYS} summary={read?.id === documentId ? read.outcome : null}
        submittedAt={submittedAt} replayHref={replayHref} compareHref={null} />
    </section>
  );
}
