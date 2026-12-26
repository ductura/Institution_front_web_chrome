"use client";

// PRIKAZ-RADA-WEB-STUDENT and RIT-1 (D-334): what the teacher sees about how the work came about, for its student, from
// the same components and the same routes: the sessions with speed, pauses and rhythm ("Kako je rad nastao"), the raw
// rhythm and, on a submitted work, the facts column. The student sees the figures the teacher sees (PRODUCT §5 rule 5).
import { useEffect, useMemo, useState } from "react";

import { createApi } from "@/client/api";
import { fetchProcessSummary, type SummaryOutcome } from "../../../../../src/client/process-summary.ts";

import WorkDigest from "../teacher/work-digest/WorkDigest";
import type { ChangeAt } from "../teacher/work-overview/change-at";
import WorkOverview from "../teacher/work-overview/WorkOverview";
import { readSummaryDetails } from "../teacher/n10/port";
import type { N10Note, SummaryDetails } from "../teacher/n10/model";
import { momentsOf, unlistedOf } from "../teacher/work-origin/moments";
import Talk from "../teacher/work-origin/Talk";
import TextOrigin from "../teacher/work-origin/TextOrigin";
import { RecordLimits } from "../shared/record-limits/RecordLimits";
import type { ReplayOrigin } from "../shared/replay-entry/entry";
import { readMarkedText } from "../shared/provenance/text-read";
import WorkShare from "../teacher/n06/WorkShare";
import WorkFacts from "../teacher/n06/WorkFacts";
import RhythmSection from "../teacher/review/rhythm/RhythmSection";
import { studentDigestPort } from "./digest-port";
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

/** The student's own notes on the assignment; null when they cannot be read. */
async function ownNotes(assignmentId: string): Promise<readonly N10Note[] | null> {
  try {
    const answer = await createApi()("student.submission-notes.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok ? answer.body.notes.map(({ id, text, createdAt }) => ({ id, text, createdAt })) : null;
  } catch {
    return null;
  }
}

type Work = { documentId: string; assignmentId: string | null; replayHref: string | null; replayOrigin: ReplayOrigin };

/** What stands on the teacher's page, in its order: the five figures, the sessions, where the text is from, what to talk about. */
function Figures({ documentId, assignmentId, summary, replayHref, replayOrigin }: Work & { summary: SummaryOutcome | null }) {
  const [read, setRead] = useState<{ id: string; details: SummaryDetails | null; notes: readonly N10Note[] | null } | null>(null);
  const [changeAt, setChangeAt] = useState<ChangeAt | null>(null);
  useEffect(() => {
    let live = true;
    // Kept by the assignment, so a returned work has them too, as on the teacher's page.
    void Promise.all([readSummaryDetails(documentId, ALWAYS), assignmentId === null ? null : ownNotes(assignmentId)])
      .then(([details, notes]) => { if (live) setRead({ id: documentId, details: details.kind === "ok" ? details.details : null, notes }); });
    return () => { live = false; };
  }, [documentId, assignmentId]);
  const port = useMemo(() => studentDigestPort(assignmentId), [assignmentId]);
  const known = summary?.kind === "ok" && read?.id === documentId ? { summary: summary.summary, ...read } : null;
  return <>
    {known !== null && <div className={styles.figures}><WorkDigest plain port={port} documentId={documentId} summary={known.summary} details={known.details} /></div>}
    <div className={styles.figures}><WorkOverview onRecord={setChangeAt} plain brief={known !== null} replayOrigin={replayOrigin} documentId={documentId} summary={summary} replayHref={replayHref} /></div>
    <div className={`${styles.figures} ${styles.pair}`}>
      <TextOrigin plain documentId={documentId} call={readMarkedText} replayHref={replayHref} replayOrigin={replayOrigin} />
      {known !== null && <Talk plain changeAt={changeAt} unlisted={unlistedOf(known.summary, known.details, known.notes)} moments={momentsOf(known.summary, known.details, known.notes ?? [])} replayHref={replayHref} replayOrigin={replayOrigin} />}
    </div>
    <div className={styles.figures}><RhythmSection plain documentId={documentId} /></div>
  </>;
}

/** How the submitted work came about. */
export function SubmittedFigures({ documentId, assignmentId, submittedAt, replayHref }: { documentId: string; assignmentId: string; submittedAt: string; replayHref: string }) {
  const summary = useSummary(documentId);
  return <>
    <Figures documentId={documentId} assignmentId={assignmentId} summary={summary} replayHref={replayHref} replayOrigin="submitted" />
    <details className={styles.all}>
      <summary>{workFiguresHr.all}</summary>
      <WorkShare documentId={documentId} folded />
      <section className={styles.facts} aria-label={workFiguresHr.facts}>
        {/* The student has no page that compares versions; the teacher's link to it is left out. */}
        <WorkFacts documentId={documentId} current={ALWAYS} summary={summary}
          submittedAt={submittedAt} replayHref={replayHref} compareHref={null} />
      </section>
    </details>
    <div className={styles.figures}><RecordLimits /></div>
  </>;
}

/** The same figures while the work is written, in the window "Što se bilježi": the teacher sees them then too. */
export function DraftFigures({ documentId, assignmentId, replayHref }: { documentId: string; assignmentId: string | null; replayHref: string | null }) {
  const summary = useSummary(documentId);
  return <>
    <Figures documentId={documentId} assignmentId={assignmentId} summary={summary} replayHref={replayHref} replayOrigin="work" />
    <div className={styles.figures}><WorkShare documentId={documentId} folded /></div>
    <div className={styles.figures}><RecordLimits /></div>
  </>;
}
