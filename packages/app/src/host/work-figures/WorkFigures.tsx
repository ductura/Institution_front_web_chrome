"use client";

// PRIKAZ-RADA-WEB-STUDENT and RIT-1 (D-334): what the teacher sees about how the work came about, for its student, from
// the same components and the same routes: the sessions with speed, pauses and rhythm ("Kako je rad nastao"), the raw
// rhythm and, on a submitted work, the facts column. The student sees the figures the teacher sees (PRODUCT §5 rule 5).
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";
import { fetchProcessSummary, type SummaryOutcome } from "../../../../../src/client/process-summary.ts";

import WorkOverview from "../teacher/work-overview/WorkOverview";
import { readSummaryDetails } from "../teacher/n10/port";
import type { N10Note, SummaryDetails } from "../teacher/n10/model";
import { momentsOf, unlistedOf } from "../teacher/work-origin/moments";
import Talk from "../teacher/work-origin/Talk";
import TextOrigin from "../teacher/work-origin/TextOrigin";
import type { ReplayOrigin } from "../shared/replay-entry/entry";
import { readMarkedText } from "../shared/provenance/text-read";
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

/** The student's own notes at the submission; null when they cannot be read. */
async function ownNotes(assignmentId: string): Promise<readonly N10Note[] | null> {
  try {
    const answer = await createApi()("student.submission-notes.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok ? answer.body.notes.map(({ id, text, createdAt }) => ({ id, text, createdAt })) : null;
  } catch {
    return null;
  }
}

/** "Odakle je tekst" and "Za razgovor", as they stand on the teacher's page. */
function OriginFigures({ documentId, assignmentId, summary, replayHref, replayOrigin }: {
  documentId: string; assignmentId: string | null; summary: SummaryOutcome | null; replayHref: string | null; replayOrigin: ReplayOrigin;
}) {
  const [read, setRead] = useState<{ id: string; details: SummaryDetails | null; notes: readonly N10Note[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([readSummaryDetails(documentId, ALWAYS), assignmentId === null ? [] : ownNotes(assignmentId)])
      .then(([details, notes]) => { if (live) setRead({ id: documentId, details: details.kind === "ok" ? details.details : null, notes }); });
    return () => { live = false; };
  }, [documentId, assignmentId]);
  return <>
    <div className={styles.figures}><TextOrigin plain documentId={documentId} call={readMarkedText} replayHref={replayHref} replayOrigin={replayOrigin} /></div>
    {summary?.kind === "ok" && read?.id === documentId && (
      <div className={styles.figures}><Talk plain unlisted={unlistedOf(summary.summary, read.details, read.notes)} moments={momentsOf(summary.summary, read.details, read.notes ?? [])} replayHref={replayHref} replayOrigin={replayOrigin} /></div>
    )}
  </>;
}

/** How the submitted work came about. */
export function SubmittedFigures({ documentId, assignmentId, submittedAt, replayHref }: { documentId: string; assignmentId: string; submittedAt: string; replayHref: string }) {
  const summary = useSummary(documentId);
  return <>
    <div className={styles.figures}><WorkOverview plain replayOrigin="submitted" documentId={documentId} summary={summary} replayHref={replayHref} /></div>
    <OriginFigures documentId={documentId} assignmentId={assignmentId} summary={summary} replayHref={replayHref} replayOrigin="submitted" />
    <div className={styles.figures}><RhythmSection plain documentId={documentId} /></div>
    <details className={styles.all}>
      <summary>{workFiguresHr.all}</summary>
      <section className={styles.facts} aria-label={workFiguresHr.facts}>
        {/* The student has no page that compares versions; the teacher's link to it is left out. */}
        <WorkFacts documentId={documentId} current={ALWAYS} summary={summary}
          submittedAt={submittedAt} replayHref={replayHref} compareHref={null} />
      </section>
    </details>
  </>;
}

/** The same figures while the work is written, in the window "Što se bilježi": the teacher sees them then too. */
export function DraftFigures({ documentId, replayHref }: { documentId: string; replayHref: string | null }) {
  const summary = useSummary(documentId);
  return <>
    <div className={styles.figures}><WorkOverview plain draft replayOrigin="work" documentId={documentId} summary={summary} replayHref={replayHref} /></div>
    <OriginFigures documentId={documentId} assignmentId={null} summary={summary} replayHref={replayHref} replayOrigin="work" />
    <div className={styles.figures}><RhythmSection plain documentId={documentId} /></div>
  </>;
}
