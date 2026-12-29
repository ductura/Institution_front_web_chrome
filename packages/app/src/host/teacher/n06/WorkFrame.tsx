"use client";

import { LinkArrow, Skeleton, StateTag } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { messagesHr as t } from "@/lib/i18n/messages.hr";
import type { SummaryOutcome } from "@/client/process-summary";
import { PlanWork } from "./ReviewDialogs";
import StudioFrame, { type StudioSlots } from "./StudioFrame";
import { openingView } from "../../editor/opening/opening-view";
import LiveShell from "./LiveShell";
import { trackCommentViewport } from "../../editor/shell/comment-viewport";
import { LockIcon } from "../../public/landing/icons";
import { WorkPage } from "../../shared/work-page/WorkPage";
import ProcessTimeline from "./ProcessTimeline";
import StatusBar from "./StatusBar";
import type { OutlineEntry } from "./outline-model";
import WorkOutline from "./WorkOutline";
import { RevisionSection } from "../revision";
import styles from "./frame.module.css";
import { appHref } from "@/components/shell/nav";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { duePassed, extensionPath, gapsBanner, isLate, handInOf, isSubmitted, links, sequence, showNotSubmittedBanner, stateLine, type Facts, type ProcessGap } from "./model";
import { readFrame, type FrameRead, type WorkAccessLost } from "./read";
import { taskHeading, useTaskContext } from "./task-context";
import { workFrameMessages as text } from "./messages.hr";

const ALWAYS = (): boolean => true;

/**
 * N-06 frame around the work (WEB-2150): back link, heading, state line, "Slijed rada", links, previous/next work
 * and the banners. The text and the aside stay the page's (LiveText, comments, summary); nothing here writes.
 */
export default function WorkFrame({ documentId, planRevision, current = ALWAYS, onAccessLost, liveSubmitted = false, liveEnded = false, resumeReturnedWork, gaps, deadlinePassed: given = null, started = true, text: body, aside: tools, below = null, summary = null, words = null, outline = [], ...slots }: StudioSlots & {
  planRevision?: number | null; documentId: string; current?: () => boolean; gaps: readonly ProcessGap[]; deadlinePassed?: boolean | null; started?: boolean;
  text: ReactNode; aside: ReactNode | ((facts: Facts | null) => ReactNode);
  onAccessLost?: (reason: WorkAccessLost) => void;
  liveSubmitted?: boolean; liveEnded?: boolean; resumeReturnedWork?: (round: number) => void;
  /** The long explanatory cards (summary, origin map, record limits, sources): under the text on a wide screen, after the aside on a narrow one. */
  below?: ReactNode;
  /** PRIKAZ-RADA-WEB: the process summary the page already reads, for the facts column and the bottom bar. */
  summary?: SummaryOutcome | null; words?: number | null;
  /** PRIKAZ-RADA-GRAF: the headings of the text on screen, for "Struktura rada". */
  outline?: readonly OutlineEntry[];
}) {
  const { base } = useHost();
  useEffect(trackCommentViewport, []);
  const region = useRegion("hr");
  const [read, setRead] = useState<FrameRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // F4-NAS-R16: a confirmed revision change re-reads the facts (new "Zatražena dorada · rok") without the skeleton,
  // which would unmount the revision section and its toast.
  const [refresh, setRefresh] = useState(0);
  const onChanged = useCallback(() => setRefresh((n) => n + 1), []);
  const seen = useRef("");
  const [stale, setStale] = useState(false);
  const denied = read?.kind === "signedOut" || read?.kind === "notFound" ? read.kind : null;
  useEffect(() => {
    if (denied || liveEnded || !current()) return;
    let live = true;
    const key = `${documentId}:${attempt}`;
    const first = seen.current !== key;
    if (first) { seen.current = key; setRead(null); }
    void readFrame(documentId).then((next) => {
      if (!live || !current()) return;
      // A refusal of the work itself ends the live reader and all of its panels.
      if (next.kind === "signedOut" || next.kind === "notFound") {
        setRead(next);
        onAccessLost?.(next.kind);
        return;
      }
      // A stale or missing live header alone must never release the submitted snapshot.
      if (liveSubmitted && next.kind === "ready" && next.facts.state === "nije_predano" && next.facts.revisionDue)
        resumeReturnedWork?.(next.facts.revisionDue.round);
      const keep = !first && next.kind === "unavailable";
      setStale(keep);
      setRead((prior) => keep && prior?.kind === "ready" ? prior : next);
    });
    return () => { live = false; };
  }, [documentId, current, attempt, refresh, denied, onAccessLost, liveEnded, liveSubmitted, resumeReturnedWork]);

  // F4-NAS-R12: the assignment's title and kind in the heading; "Rad" until read or when the course list does not name it.
  const context = useTaskContext(!liveEnded && read?.kind === "ready" ? read.facts.assignmentId : null);
  // NAS-R05: the deadline comes from the same teacher.courses.get read, only for an unsubmitted work; an explicit prop wins.
  const courseDeadline = read?.kind === "ready" && read.facts.state === "nije_predano" ? duePassed(context?.dueAt, Date.now()) : null;
  const deadlinePassed = given ?? courseDeadline;

  const workPath = liveWorkHref(documentId) ?? "";
  const backHref = appHref(base, "/nastavnik/moji-kolegiji");
  const layout = (inner: ReactNode) => <div className={styles.two}>{inner}{below !== null && <div className={styles.below}>{below}</div>}</div>;
  const sheet = (
    <div className={styles.sheet}>
      <p className={styles.seal}><LockIcon className={styles.sealIcon} />{text.readOnly}</p>
      <WorkOutline entries={outline} />
      <div role="region" aria-label={text.sheetLabel}>{body}</div>
    </div>
  );
  if (denied) return <WorkPage back={backHref} backLabel={text.backToCourses}><p role="alert">{t.liveView.connection[denied]}</p></WorkPage>;
  if (liveEnded) return <WorkPage back={backHref} backLabel={text.backToCourses}>{slots.connection}{body}</WorkPage>;
  if (read === null) return <WorkPage back={backHref} backLabel={text.backToCourses}><Skeleton label={text.loading} /></WorkPage>;
  const aside = typeof tools === "function" ? tools(read.kind === "ready" && !stale && current() ? read.facts : null) : tools;
  const reader = layout(<>
    <div className={styles.main}>{slots.connection}{sheet}</div>
    <aside className={styles.aside}>{slots.comments}{aside}{slots.changes}</aside>
  </>);
  if (read.kind !== "ready") {
    return (
      <WorkPage back={backHref} backLabel={text.backToCourses}>
        <p role="alert">{text.error}</p>
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
        {reader}
      </WorkPage>
    );
  }
  const facts: Facts = read.facts;
  const title = taskHeading(facts.studentName, context);
  const items = sequence(facts, region);
  const submitted = isSubmitted(facts) ? handInOf(facts) : null;
  const { view, visibleSubmissionId } = openingView({ role: "teacher", started, facts, liveSubmitted, stale, reader: slots });
  const stamp = view === "draft" ? text.stampLive : view === "submission" && submitted && submitted.version === slots.shownSubmission?.revision
    ? text.stampSubmitted(submitted.version) : null;
  const sessions = summary?.kind === "ok" ? summary.summary.sessions.count : null;
  const gapText = isSubmitted(facts) ? gapsBanner(gaps, region) : null;
  const step = (id: string | null, label: string, rel: "prev" | "next") => {
    const href = liveWorkHref(id);
    return href === null ? <span aria-disabled="true" className="btn secondary">{label}</span>
      : <a href={appHref(base, href)} rel={rel} className="btn secondary">{label}</a>;
  };
  return (
    <RevisionSection liveFacts={facts} documentId={documentId} current={current}
      visibleSubmissionId={visibleSubmissionId} onChanged={onChanged} compareHref={isSubmitted(facts) && workPath !== "" ? appHref(base, `${workPath}/usporedba`) : undefined}>
      {(rev) => {
        const details = (
          <section className={`panel ${styles.head}`}>
            <div className={styles.titleRow}>
              <h1>{title}</h1>
              {stamp && <p className={styles.stamp} data-s={submitted === null ? "live" : "ok"}>{stamp}</p>}
            </div>
            {isLate(facts) && <p><StateTag state="late" /></p>}
            <p>{stateLine(facts, region)}</p>
            {items.length === 0 ? <p className="meta">{text.seqEmpty}</p>
              : <ol className="facts" aria-label={text.seqLabel}>{items.map((i) => <li key={i}>{i}</li>)}</ol>}
            <nav className={styles.links} aria-label={text.linksLabel}>
              {links(facts, workPath).filter((l) => view === "start" || view === "pending" || !["replay", "compare", "consultations"].includes(l.key)).map((l) => <a key={l.key} href={l.path.startsWith("#") ? l.path : appHref(base, l.path)}>{l.label}</a>)}
            </nav>
            <div className={styles.acts}>
              {rev.action}
              <nav className={styles.acts} aria-label={text.steps}>{step(facts.previousId, text.prev, "prev")}{step(facts.nextId, text.next, "next")}</nav>
            </div>
          </section>
        );
        const banners = <>
          {rev.banner}
          {stale && <div className="banner"><p role="status">{text.error}</p>
            <button type="button" className="btn" onClick={onChanged}>{text.retry}</button></div>}
          {gapText !== null && <div className="banner" role="status"><p>{gapText}</p><a href={appHref(base, `${workPath}/sazetak`)}>{text.gapsLink}<LinkArrow /></a></div>}
          {showNotSubmittedBanner(facts, deadlinePassed) && (
            <div className="banner" role="status"><p>{text.notSubmittedBanner}</p><a href={appHref(base, extensionPath(facts.assignmentId))}>{text.extensionLink}<LinkArrow /></a></div>
          )}
        </>;
        if (view === "start") return (
          <WorkPage back={backHref} backLabel={text.backToCourses} crumb={title} wide>
            {details}{banners}<p className="note">{text.notStarted}</p>{rev.dialog}
          </WorkPage>
        );
        if (view === "pending") return (
          <WorkPage back={backHref} backLabel={text.backToCourses} crumb={title} wide>
            <div data-work-pending="">
              {details}{banners}
              {!stale && <button type="button" className="btn" onClick={onChanged}>{text.retry}</button>}
              {reader}
            </div>
            {rev.dialog}
          </WorkPage>
        );
        const timeline = (
          <div id="sazetak-procesa">
            <ProcessTimeline documentId={documentId} context={context} assignmentId={facts.assignmentId} summary={summary} replayHref={workPath === "" ? null : appHref(base, `${workPath}/reprodukcija`)}
              summaryHref={appHref(base, `${workPath}/sazetak`)} />
          </div>
        );
        const status = <StatusBar version={submitted?.version ?? null} words={words} sessions={sessions} />;
        if (view === "draft") return (
          <PlanWork.Provider value={{ documentId, revision: planRevision }}>
            <LiveShell documentId={documentId} facts={facts} context={context} outline={outline} workHref={appHref(base, workPath)}
              details={details} banners={banners} aside={<div className={styles.aside}>{aside}</div>} below={below} status={status}
              timeline={timeline} reviewDocument={slots.reviewDocument} comments={slots.comments} changes={slots.changes}
              connection={slots.connection} placed={slots.placed} prepareRevision={rev.prepare} versions={slots.versions}
              sources={slots.sources} selection={slots.selection} onStudioComment={slots.onStudioComment}>
              {body}
            </LiveShell>
            {rev.dialog}
          </PlanWork.Provider>
        );
        return <PlanWork.Provider value={{ documentId, revision: slots.readable ? planRevision : null }}>
          <StudioFrame documentId={documentId} prepareRevision={rev.prepare} {...slots} facts={facts} context={context} outline={outline} summary={summary}
            workHref={appHref(base, workPath)} backHref={backHref} details={details} banners={banners}
            aside={<div className={styles.aside}>{aside}</div>} below={below}
            status={status} timeline={timeline}>
            {body}
          </StudioFrame>
          {rev.dialog}
        </PlanWork.Provider>;
      }}
    </RevisionSection>
  );
}
