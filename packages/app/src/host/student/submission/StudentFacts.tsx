"use client";

// PRIKAZ-RADA-WEB-STUDENT: the teacher's facts column and bottom bar on the submitted work (ED-MENTOR-POGLED moved them
// here from the removed separate teacher page), from the same routes the
// teacher's view reads (projection.process-summary.post, work.versions.get, work.origin-thresholds.get and the signed
// receipt), so the student sees what the teacher sees (P-1 2.2).
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { fetchProcessSummary, type SummaryOutcome } from "../../../../../../src/client/process-summary.ts";

import ProcessTimeline from "../../teacher/n06/ProcessTimeline";
import StatusBar from "../../teacher/n06/StatusBar";
import WorkFacts from "../../teacher/n06/WorkFacts";
import styles from "./facts.module.css";
import { submittedWorkHr } from "./submitted-work.messages.hr";

const ALWAYS = (): boolean => true;

type Receipt = { readonly submittedAt: string; readonly version: number };

/** The signed receipt the teacher's view shows (requestedAt and revision), or null when there is none or it cannot be read. */
async function readReceipt(assignmentId: string): Promise<Receipt | null> {
  try {
    const answer = await createApi()("student.submission.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!answer.ok || answer.status !== 200 || answer.body.state !== "potvrdeno") return null;
    const p = answer.body.receipt.payload;
    return { submittedAt: p.requestedAt, version: p.revision };
  } catch {
    return null;
  }
}

/** The process summary of the student's document, read once for the timeline above the text and the facts beside it. */
function useStudentSummary(documentId: string | null): SummaryOutcome | null {
  const [summary, setSummary] = useState<{ id: string; outcome: SummaryOutcome } | null>(null);
  useEffect(() => {
    if (documentId === null) return;
    let live = true;
    void fetchProcessSummary(documentId).then((outcome) => { if (live) setSummary({ id: documentId, outcome }); });
    return () => { live = false; };
  }, [documentId]);
  return summary !== null && summary.id === documentId ? summary.outcome : null;
}

/** PRIKAZ-RADA-GRAF: "Kako je rad nastao" across the student's sheet, under the heading, as wide as the text. */
function StudentTimeline({ documentId, summary, replayHref }: { documentId: string; summary: SummaryOutcome | null; replayHref: string }) {
  return <div className={styles.timeline}><ProcessTimeline replayOrigin="submitted" documentId={documentId} summary={summary} replayHref={replayHref} /></div>;
}

/** How the submitted work came about: its timeline and facts. */
export function SubmittedOrigin({ assignmentId, documentId, replayHref, factsHref }: { assignmentId: string; documentId: string; replayHref: string; factsHref: string }) {
  const summary = useStudentSummary(documentId);
  return <>
    <StudentTimeline documentId={documentId} summary={summary} replayHref={replayHref} />
    <StudentFacts assignmentId={assignmentId} documentId={documentId} summary={summary} replayHref={factsHref} />
  </>;
}

function StudentFacts({ assignmentId, documentId, summary, replayHref }: {
  assignmentId: string; documentId: string; summary: SummaryOutcome | null; replayHref: string;
}) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  useEffect(() => {
    let live = true;
    void readReceipt(assignmentId).then((next) => { if (live) setReceipt(next); });
    return () => { live = false; };
  }, [assignmentId]);
  const sessions = summary?.kind === "ok" ? summary.summary.sessions.count : null;
  return (
    <div className={styles.facts}>
      <section className={styles.card} aria-label={submittedWorkHr.factsColumn}>
        {/* The student has no page that compares versions; the teacher's link to it is left out. */}
        <WorkFacts documentId={documentId} current={ALWAYS} summary={summary} submittedAt={receipt?.submittedAt ?? null}
          replayHref={replayHref} compareHref={null} />
      </section>
      <StatusBar version={receipt?.version ?? null} sessions={sessions} />
    </div>
  );
}
