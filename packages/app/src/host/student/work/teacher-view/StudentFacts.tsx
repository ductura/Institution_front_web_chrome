"use client";

// PRIKAZ-RADA-WEB-STUDENT: the teacher's facts column and bottom bar in "Kako vidi nastavnik", from the same routes the
// teacher's view reads (projection.process-summary.post, work.versions.get, work.origin-thresholds.get and the signed
// receipt), so the student sees what the teacher sees (P-1 2.2).
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../../src/client/api.ts";
import { fetchProcessSummary, type SummaryOutcome } from "../../../../../../../src/client/process-summary.ts";

import ProcessTimeline from "../../../teacher/n06/ProcessTimeline";
import StatusBar from "../../../teacher/n06/StatusBar";
import WorkFacts from "../../../teacher/n06/WorkFacts";
import styles from "./facts.module.css";
import { teacherViewText as t } from "./messages.hr";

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

export default function StudentFacts({ assignmentId, documentId, replayHref }: { assignmentId: string; documentId: string; replayHref: string }) {
  const [summary, setSummary] = useState<SummaryOutcome | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  useEffect(() => {
    let live = true;
    void fetchProcessSummary(documentId).then((next) => { if (live) setSummary(next); });
    void readReceipt(assignmentId).then((next) => { if (live) setReceipt(next); });
    return () => { live = false; };
  }, [assignmentId, documentId]);
  const sessions = summary?.kind === "ok" ? summary.summary.sessions.count : null;
  return (
    <div className={styles.facts}>
      <ProcessTimeline documentId={documentId} summary={summary} replayHref={replayHref} />
      <section className={styles.card} aria-label={t.factsColumn}>
        {/* The student has no page that compares versions; the teacher's link to it is left out. */}
        <WorkFacts documentId={documentId} current={ALWAYS} summary={summary} submittedAt={receipt?.submittedAt ?? null}
          replayHref={replayHref} compareHref={null} />
      </section>
      <StatusBar version={receipt?.version ?? null} sessions={sessions} />
    </div>
  );
}
