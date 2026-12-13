"use client";

import { Skeleton, StateTag } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { LockIcon } from "../../public/landing/icons";
import MentorFrame, { PaperHeading, type ThreadStats } from "./MentorFrame";
import { WorkPage } from "../n07/WorkPage";
import ProcessTimeline from "./ProcessTimeline";
import { chaptersOf, type Chapter, type OutlineEntry } from "./outline-model";
import WorkOutline from "./WorkOutline";
import { RevisionSection } from "../revision";
import styles from "./frame.module.css";
import { appHref } from "@/components/shell/nav";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import { useHost } from "../../context";
import { duePassed, extensionPath, gapsBanner, isLate, isSubmitted, links, sequence, showNotSubmittedBanner, stateLine, type Facts, type ProcessGap } from "./model";
import { readFrame, type FrameRead } from "./read";
import { taskHeading, useTaskContext } from "./task-context";
import { workFrameMessages as text } from "./messages.hr";

const ALWAYS = (): boolean => true;

/**
 * N-06 frame around the work (WEB-2150): back link, heading, state line, "Slijed rada", links, previous/next work
 * and the banners. The text and the aside stay the page's (LiveText, comments, summary); nothing here writes.
 */
export default function WorkFrame({ documentId, current = ALWAYS, gaps, deadlinePassed: given = null, started = true, text: given_text, aside, below = null, summary = null, words = null, outline = [], chapters, comments = null, threads = null, connection = null, lastView = null, extraLinks = null }: {
  /** NAST-1: the connection state for the top bar; the last-view lines and the further links go to the "..." menu of the toolbar. */
  connection?: { ok: boolean; label: string } | null; lastView?: ReactNode; extraLinks?: ReactNode;
  documentId: string; current?: () => boolean; gaps: readonly ProcessGap[]; deadlinePassed?: boolean | null; started?: boolean;
  /** The text; a function receives the title block, which the text draws inside the paper. */
  text: ReactNode | ((heading: ReactNode) => ReactNode); aside: ReactNode;
  /** The long explanatory cards (summary, origin map, record limits, sources): under the text on a wide screen, after the aside on a narrow one. */
  below?: ReactNode;
  /** PRIKAZ-RADA-WEB: the process summary the page already reads, for the facts column and the bottom bar. */
  summary?: SummaryOutcome | null; words?: number | null;
  /** PRIKAZ-RADA-GRAF: the headings of the text on screen, for "Struktura rada". */
  outline?: readonly OutlineEntry[];
  /** NAST-1: the chapters with their comment counts (from the page's comments); built from the outline alone when absent. */
  chapters?: { chapters: readonly Chapter[]; unplaced: number };
  /** NAST-1: the comments card, the open/resolved filter and the "new comment" action of the right panel. */
  comments?: ReactNode; threads?: ThreadStats | null;
}) {
  const { base } = useHost();
  const [read, setRead] = useState<FrameRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // F4-NAS-R16: a confirmed revision change re-reads the facts (new "Zatražena dorada · rok") without the skeleton,
  // which would unmount the revision section and its toast.
  const [refresh, setRefresh] = useState(0);
  const onChanged = useCallback(() => setRefresh((n) => n + 1), []);
  const seen = useRef("");
  useEffect(() => {
    let live = true;
    const key = `${documentId}:${attempt}`;
    if (seen.current !== key) { seen.current = key; setRead(null); }
    void readFrame(documentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [documentId, attempt, refresh]);

  // F4-NAS-R12: the assignment's title and kind in the heading; "Rad" until read or when the course list does not name it.
  const context = useTaskContext(read?.kind === "ready" ? read.facts.assignmentId : null);
  // NAS-R05: the deadline comes from the same teacher.courses.get read, only for an unsubmitted work; an explicit prop wins.
  const courseDeadline = read?.kind === "ready" && read.facts.state === "nije_predano" ? duePassed(context?.dueAt, Date.now()) : null;
  const deadlinePassed = given ?? courseDeadline;

  const bodyOf = (heading: ReactNode): ReactNode => (typeof given_text === "function" ? given_text(heading) : given_text);
  const body = bodyOf(null);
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
  if (read === null) return <WorkPage back={backHref} backLabel={text.backToCourses}><Skeleton label={text.loading} /></WorkPage>;
  if (read.kind !== "ready") {
    return (
      <WorkPage back={backHref} backLabel={text.backToCourses}>
        <p role="alert">{text.error}</p>
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
        {layout(<><div className={styles.main}>{sheet}</div><aside className={styles.aside}>{aside}</aside></>)}
      </WorkPage>
    );
  }
  const facts: Facts = read.facts;
  const title = taskHeading(facts.studentName, context);
  const items = sequence(facts);
  const submitted = isSubmitted(facts) && facts.receipt !== null ? facts.receipt : null;
  const stamp = submitted === null ? text.stampLive : text.stampSubmitted(submitted.version);
  const sessions = summary?.kind === "ok" ? summary.summary.sessions.count : null;
  const gapText = isSubmitted(facts) ? gapsBanner(gaps) : null;
  const step = (id: string | null, label: string, rel: "prev" | "next") => {
    const href = liveWorkHref(id);
    return href === null ? <span aria-disabled="true" className="btn secondary">{label}</span>
      : <a href={appHref(base, href)} rel={rel} className="btn secondary">{label}</a>;
  };
  const linkList = links(facts, workPath);
  const hrefOf = (l: { path: string }) => (l.path.startsWith("#") ? l.path : appHref(base, l.path));
  const shownChapters = chapters ?? chaptersOf(null, outline, []);
  const versionLink = linkList.find((l) => l.key === "submission");
  const viewKeys = ["compare", "replay"];
  const views = linkList.filter((l) => viewKeys.includes(l.key)).map((link) => ({ link, href: hrefOf(link) }));
  const rows = linkList.filter((l) => !viewKeys.includes(l.key)).map((link) => ({ link, href: hrefOf(link) }));
  return (
    <RevisionSection documentId={documentId} current={current} onChanged={onChanged} compareHref={isSubmitted(facts) && workPath !== "" ? appHref(base, `${workPath}/usporedba`) : undefined}>
      {(rev) => (
        <MentorFrame backHref={backHref} backLabel={text.backToCourses} title={title} stamp={stamp}
          studentName={facts.studentName ?? ""} sessions={sessions} words={started ? words : null} views={views} rows={rows} chapters={shownChapters.chapters} unplaced={shownChapters.unplaced}
          revision={{ count: rev.count ?? 0, banner: rev.banner, action: rev.action }}
          threads={threads} version={submitted?.version ?? null}
          versionHref={versionLink === undefined ? null : hrefOf(versionLink)}
          work={<>
            {isLate(facts) && <p><StateTag state="late" /></p>}
            <p>{stateLine(facts)}</p>
            {items.length === 0 ? <p className="meta">{text.seqEmpty}</p>
              : <ol className="facts" aria-label={text.seqLabel}>{items.map((i) => <li key={i}>{i}</li>)}</ol>}
            <nav className={styles.acts} aria-label={text.steps}>{step(facts.previousId, text.prev, "prev")}{step(facts.nextId, text.next, "next")}</nav>
            {gapText !== null && <div className="banner" role="status"><p>{gapText}</p><a href={appHref(base, `${workPath}/sazetak`)}>{text.gapsLink}</a></div>}
            {showNotSubmittedBanner(facts, deadlinePassed) && (
              <div className="banner" role="status"><p>{text.notSubmittedBanner}</p><a href={appHref(base, extensionPath(facts.assignmentId))}>{text.extensionLink}</a></div>
            )}
            {!started ? <p className="note">{text.notStarted}</p> : (
              /* Daniel 9. 12.: the figures and the share only; the curve, the sessions, the facts and the origin map are on "Sažetak procesa". */
              <div id="sazetak-procesa">
                <ProcessTimeline documentId={documentId} summary={summary} replayHref={workPath === "" ? null : appHref(base, `${workPath}/reprodukcija`)}
                  summaryHref={appHref(base, `${workPath}/sazetak`)} />
              </div>
            )}
            {started && <div data-work-aside>{aside}</div>}
          </>}
          comments={started ? comments : null} sources={started ? below : null}
          sheet={started ? <div className={styles.sheet}>
            <div role="region" aria-label={text.sheetLabel}>{bodyOf(<PaperHeading title={title} stamp={stamp} stampTone={submitted === null ? "live" : "ok"} studentName={facts.studentName ?? ""} />)}</div>
          </div> : null}
          connection={connection} lastView={lastView} extraLinks={extraLinks}
          dialog={rev.dialog} />
      )}
    </RevisionSection>
  );
}
