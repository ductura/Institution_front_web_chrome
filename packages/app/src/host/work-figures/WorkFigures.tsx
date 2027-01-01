"use client";

// PRIKAZ-RADA-WEB-STUDENT and RIT-1 (D-334): what the teacher sees about how the work came about, for its student, from
// the same components and the same routes: the sessions with speed, pauses and rhythm ("Kako je rad nastao"), the raw
// rhythm and, on a submitted work, the facts column. The student sees the figures the teacher sees (PRODUCT §5 rule 5).
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";
import { fetchProcessSummary, type SummaryOutcome } from "../../../../../src/client/process-summary.ts";

import { studentLinks } from "../teacher/work-digest/links";
import WorkDigest from "../teacher/work-digest/WorkDigest";
import type { ChangeAt } from "../teacher/work-overview/change-at";
import WorkOverview from "../teacher/work-overview/WorkOverview";
import { readSummaryDetails } from "../teacher/n10/port";
import { agreesWith, type N10Note, type SummaryProjection } from "../teacher/n10/model";
import { n10Messages } from "../teacher/n10/messages.hr";
import { useBrief } from "../teacher/n10/brief";
import { onJump, RecordRows } from "../teacher/n10/SummaryPage";
import Glimpse, { LIMITS_ID } from "../teacher/n10/Glimpse";
// The teacher's "Kako je rad nastao" sheet, so the two pages are laid out by the same rules.
import page from "../teacher/n10/SummaryPage.module.css";
import { ImportFiles } from "../teacher/work-origin/import-files";
import { momentsOf, unlistedOf } from "../teacher/work-origin/moments";
import Talk from "../teacher/work-origin/Talk";
import { PlaceFilterContext, type PlaceFilter } from "../teacher/work-origin/place-filter";
import TextOrigin from "../teacher/work-origin/TextOrigin";
import { PeriodContext, PeriodLine, WholeWork, type Period } from "../teacher/work-overview/period";
import { RecordLimits } from "../shared/record-limits/RecordLimits";
import { replayLink, type ReplayOrigin } from "../shared/replay-entry/entry";
import { readMarkedText } from "../shared/provenance/text-read";
import WorkShare from "../teacher/n06/WorkShare";
import WorkFacts from "../teacher/n06/WorkFacts";
import RhythmSection from "../teacher/review/rhythm/RhythmSection";
import { PlainPanels } from "../shared/work-page/WorkPage";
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
    return answer.ok ? answer.body.notes.map(({ id, text, createdAt, selfReport }) => ({ id, text, createdAt, ...(selfReport ? { selfReport } : {}) })) : null;
  } catch {
    return null;
  }
}

type Work = { documentId: string; assignmentId: string | null; replayHref: string | null; replayOrigin: ReplayOrigin };

/** What stands on the teacher's page, laid out as it is there; `children` are the student's own rows of "O zapisu". */
function Figures({ documentId, assignmentId, summary, replayHref, replayOrigin, children }: Work & { summary: SummaryOutcome | null; children: ReactNode }) {
  const [read, setRead] = useState<{ id: string; projection: SummaryProjection | null; notes: readonly N10Note[] | null } | null>(null);
  const [changeAt, setChangeAt] = useState<ChangeAt | null>(null);
  const [chosen, choose] = useState<PlaceFilter>("all");
  const [period, choosePeriod] = useState<Period | null>(null);
  useEffect(() => { choosePeriod(null); }, [documentId]);
  const short = useBrief(documentId);
  useEffect(() => {
    let live = true;
    // Kept by the assignment, so a returned work has them too, as on the teacher's page.
    void Promise.all([readSummaryDetails(documentId, ALWAYS), assignmentId === null ? null : ownNotes(assignmentId)])
      .then(([details, notes]) => { if (live) setRead({ id: documentId, projection: details.kind === "ok" ? details : null, notes }); });
    return () => { live = false; };
  }, [documentId, assignmentId]);
  const port = useMemo(() => studentDigestPort(assignmentId), [assignmentId]);
  const known = useMemo(() => summary?.kind === "ok" && read?.id === documentId ? {
    summary: summary.summary, notes: read.notes,
    details: read.projection && agreesWith(summary.summary, read.projection) ? read.projection.details : null,
  } : null, [summary, read, documentId]);
  const imported = known?.details?.keyEvents.some((e) => e.kind === "import") ?? false;
  return <PlaceFilterContext.Provider value={{ chosen, choose }}><PeriodContext.Provider value={{ period, choosePeriod }}><ImportFiles documentId={documentId} needed={imported}><PlainPanels.Provider value={true}>
    <div className={`${page.page} ${styles.figures}`} data-origin={replayOrigin} data-brief={known !== null && short.brief ? "" : undefined} onClickCapture={short.onLink} onClick={onJump}>
      <div className={page.main}>
        {/* The region of the columns names itself "Kako je rad nastao" for a screen reader. */}
        <p className={page.title} aria-hidden="true">{n10Messages.heading}</p>
        {known !== null && <Glimpse summary={known.summary} details={known.details} replayHref={replayHref} changeAt={changeAt} from={replayOrigin} />}
        {known !== null && <div className={page.figures}><WholeWork /><WorkDigest plain links={studentLinks} port={port} documentId={documentId} summary={known.summary} details={known.details} /></div>}
        {known !== null && <button type="button" className={`btn secondary ${page.more}`} aria-expanded={!short.brief} onClick={short.toggle}>{short.brief ? n10Messages.briefMore : n10Messages.briefLess}</button>}
        <div className={page.overview}><WorkOverview onRecord={setChangeAt} brief={known !== null} replayOrigin={replayOrigin} documentId={documentId} summary={summary} replayHref={replayHref} /></div>
        <WholeWork />
        <TextOrigin plain legendLinks documentId={documentId} call={readMarkedText} replayHref={replayHref} replayOrigin={replayOrigin} />
        <section className={page.about} aria-labelledby="o-zapisu">
          <h2 id="o-zapisu">{n10Messages.aboutTitle}</h2>
          {/* The rhythm draws nothing while the faculty has it off. */}
          {/* The notes are kept by the assignment, so without one there are none. */}
          {known !== null && <RecordRows summary={known.summary} notes={assignmentId === null ? [] : known.notes ?? undefined}
            replayHref={replayHref} from={replayOrigin} gapsId={null} />}
          <RhythmSection plain documentId={documentId} />
          {children}
          <div id={LIMITS_ID}><RecordLimits /></div>
        </section>
      </div>
      {known !== null && <aside className={page.aside}>
        <Talk plain changeAt={changeAt} versions={[]} sessions={known.summary.sessions.items} unlisted={unlistedOf(known.summary, known.details, known.notes)} moments={momentsOf(known.summary, known.details, known.notes ?? [])} replayHref={replayHref} replayOrigin={replayOrigin} />
      </aside>}
    </div>
    <PeriodLine />
  </PlainPanels.Provider></ImportFiles></PeriodContext.Provider></PlaceFilterContext.Provider>;
}

/** How the submitted work came about. */
type SubmittedProps = { documentId: string; assignmentId: string; submittedAt: string; replayHref: string };
export function SubmittedFigures(props: SubmittedProps) {
  return <SubmittedRead key={JSON.stringify([props.assignmentId, props.documentId, props.submittedAt])} {...props} />;
}

function SubmittedRead({ documentId, assignmentId, submittedAt, replayHref }: SubmittedProps) {
  const summary = useSummary(documentId);
  return <Figures documentId={documentId} assignmentId={assignmentId} summary={summary} replayHref={replayHref} replayOrigin="submitted">
    <details className={page.all}>
      <summary><b>{workFiguresHr.all}</b></summary>
      <WorkShare documentId={documentId} folded />
      <section className={styles.facts} aria-label={workFiguresHr.facts}>
        {/* The student has no page that compares versions; the teacher's link to it is left out. */}
        <WorkFacts documentId={documentId} current={ALWAYS} summary={summary}
          submittedAt={submittedAt} replayHref={replayLink(replayHref, "submitted")} compareHref={null} />
      </section>
    </details>
  </Figures>;
}

/** The same figures while the work is written, in the window "Što se bilježi": the teacher sees them then too. */
export function DraftFigures({ documentId, assignmentId, replayHref }: { documentId: string; assignmentId: string | null; replayHref: string | null }) {
  const summary = useSummary(documentId);
  return <Figures documentId={documentId} assignmentId={assignmentId} summary={summary} replayHref={replayHref} replayOrigin="work">
    <WorkShare documentId={documentId} folded />
  </Figures>;
}
