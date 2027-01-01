"use client";

import { Button, Card, LinkArrow, PageFrame, PageState, PanelTabs, type PanelTab } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import type { DeclarationPort } from "../../../../../../../src/client/declaration";
import { useRegion } from "../../../settings/region/use-region";
import type { Stamp } from "../../../settings/region/region";
import { appHref } from "@/components/shell/nav";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import { useHost } from "../../../context";
import AiDeclarationSection from "../../ai-declaration/AiDeclarationSection";
import MobileReview from "../../mobile-review/MobileReview";
import type { MatchCall } from "../../../shared/provenance/contract";
import ProvenanceMap from "../../../shared/provenance/ProvenanceMap";
import type { ProvenanceCall } from "../../../shared/provenance/read";
import { replayLink } from "../../../shared/replay-entry/entry";
import SubmittedFileMap from "../../../shared/submitted-file-map/SubmittedFileMap";
import { Icon } from "../../n06/StudioIcons";
import { isSubmitted } from "../../n06/model";
import type { RhythmCall } from "../../review/rhythm/read";
import RhythmSection from "../../review/rhythm/RhythmSection";
import EventLogSection from "../../review/event-log/EventLogSection";
import { eventLogReader, type EventLogCall } from "../../review/event-log/read";
import ProcessOverview from "./ProcessOverview";
import { realExtras, type ReviewExtras } from "./extras";
import { RecordLimits } from "../../../shared/record-limits/RecordLimits";
import ExportPanel, { type ExportDeps } from "./ExportPanel";
import { exportMessages as x } from "./export-messages.hr";
import { Composition, Given, Notes, Places } from "./PgSections";
import styles from "./review.module.css";
import stack from "../card-stack.module.css";
import { contextLine, DEFAULT_TAB, gradeNote, headingOf, reviewPath, stateOf, tabOf, taskPath, type TabId } from "./model";
import { reviewReads, type HeaderRead, type ReviewReads } from "./read";
import { reviewMessages as t } from "./messages.hr";

const ALWAYS = (): boolean => true;
const firstTab = (): TabId => (typeof window === "undefined" ? DEFAULT_TAB : tabOf(window.location.search));

/** PG-11: the time of the print, set just before the browser prints (the button or the browser's own print). */
function usePrintedAt(now: () => Date, stamp: Stamp): string | null {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const before = () => flushSync(() => setAt(stamp.dateTime(now().toISOString())));
    window.addEventListener("beforeprint", before);
    return () => window.removeEventListener("beforeprint", before);
  }, [now, stamp]);
  return at;
}

const NOW = (): Date => new Date();

/**
 * "Pregled rada" (WEB-NUZ-PG; NF-5 PG-1, PG-4, PG-10; prototype screen `pregled`): one place for one work. The
 * header names the course, the assignment, the kind of work, the deadline and the state of the submission; below
 * it the views of the work are tabs. The open tab is kept in the address, so "Prethodni/Sljedeći rad" open the
 * other work on the same tab. Read only: nothing here writes, and review marks do not affect the working grade in Ductura.
 */
export default function ReviewPage({ documentId, current = ALWAYS, reads: given, matchCall, provenanceCall, rhythmCall, eventLogCall, declarationPort, extras = realExtras, exportDeps }: {
  documentId: string; current?: () => boolean; reads?: ReviewReads; matchCall?: MatchCall;
  provenanceCall?: ProvenanceCall; rhythmCall?: RhythmCall; eventLogCall?: EventLogCall; declarationPort?: DeclarationPort; extras?: ReviewExtras; exportDeps?: ExportDeps;
}) {
  const { base } = useHost();
  const reads = useMemo(() => given ?? reviewReads(current), [given, current]);
  const eventLog = useMemo(() => eventLogCall ?? eventLogReader(current), [eventLogCall, current]);
  const [result, setResult] = useState<{ documentId: string; attempt: number; read: HeaderRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Invalidate before rendering, not after the new document's effects have run.
  const read = result?.documentId === documentId && result.attempt === attempt ? result.read : null;
  const [timelineSlot, setTimelineSlot] = useState<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<TabId>(firstTab);
  const region = useRegion("hr");
  const printedAt = usePrintedAt(exportDeps?.now ?? NOW, region);
  useEffect(() => {
    let live = true;
    void reads.header(documentId).then(next => { if (live) setResult({ documentId, attempt, read: next }); });
    return () => { live = false; };
  }, [reads, documentId, attempt]);

  // A PDF may finish before React unmounts the old panel. Invalidate it as
  // soon as we leave; only a fresh explicit request may save after resume.
  const pdfEpoch = useRef(0);
  const [pendingPdf, setPendingPdf] = useState<string | null>(null);
  const beginPdf = () => {
    const request = ++pdfEpoch.current;
    setPendingPdf(documentId);
    return () => {
      if (request !== pdfEpoch.current || document.hidden) return false;
      setPendingPdf(null);
      return true;
    };
  };

  // The work can be returned from another tab. A cached page may receive both
  // visibilitychange and pageshow on resume; let pageshow own that refresh.
  useEffect(() => {
    let hidden = document.hidden;
    let cached = false;
    const visibility = () => {
      const resumed = hidden && !document.hidden;
      hidden = document.hidden;
      if (hidden) pdfEpoch.current++;
      if (resumed && !cached) setAttempt(n => n + 1);
    };
    const leaving = (event: PageTransitionEvent) => {
      pdfEpoch.current++;
      cached = event.persisted;
    };
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      pdfEpoch.current++;
      cached = false;
      hidden = document.hidden;
      if (!hidden) setAttempt(n => n + 1);
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("pageshow", restored);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("pageshow", restored);
    };
  }, []);

  const workPath = liveWorkHref(documentId) ?? "";
  const workHref = appHref(base, workPath);
  const coursesHref = appHref(base, "/nastavnik/moji-kolegiji");
  const changeTab = (id: string) => {
    const next = tabOf(`?kartica=${id}`);
    setTab(next);
    try { window.history.replaceState(window.history.state, "", appHref(base, reviewPath(workPath, next))); } catch { /* the tab still opens */ }
  };

  const toCourses = { href: coursesHref, label: t.backToCourses };
  if (read === null) return <PageFrame title={t.title} back={toCourses}><PageState kind="loading" label={t.loading} /></PageFrame>;
  if (read.kind !== "ready") {
    return (
      <PageFrame title={t.title} back={toCourses}>
        {read.kind === "unavailable"
          ? <PageState kind="error" text={t.error} retryLabel={t.retry} onRetry={() => setAttempt((n) => n + 1)} />
          : <PageState kind="empty" text={read.kind === "notFound" ? t.notFound : t.signedOut} />}
      </PageFrame>
    );
  }

  const { header } = read;
  // Direct links, adjacent works and replay returns all enter here. Keep the
  // review's readers and export unmounted until this document has a receipt,
  // or the server says that the receipt exists and opens with the students' names.
  if (!isSubmitted(header.facts) || (!header.facts.receipt && !header.withheld)) {
    return <PageFrame title={t.stateTitle} back={{ href: workHref, label: t.textOpen }}>
      <PageState kind="empty" text={t.awaitingReceipt}
        action={<Button tone="secondary" onClick={() => setAttempt(n => n + 1)}>{t.retry}</Button>} />
    </PageFrame>;
  }
  const grade = gradeNote(header.grade);
  const step = (id: string | null, label: string, rel: "prev" | "next") => {
    const path = liveWorkHref(id);
    return path === null ? <span aria-disabled="true" className="btn secondary">{label}</span>
      : <a href={appHref(base, reviewPath(path, tab))} rel={rel} className="btn secondary" data-step={rel}>{label}</a>;
  };
  const view = (title: string, body: ReactNode) => <Card level={2} title={title}><div className={stack.stack}>{body}</div></Card>;
  const tabs: readonly PanelTab[] = [
    { id: "tekst", label: t.tabText, content: <div className={stack.cards}>
      {view(t.tabText, <>
        <p className="note">{t.textNote}</p>
        <p><a href={workHref}>{t.textOpen}<LinkArrow /></a></p>
      </>)}
      <Given documentId={documentId} extras={extras} />
    </div> },
    { id: "sazetak", label: t.tabSummary, content:
      <ProcessOverview documentId={documentId} reads={reads} matchCall={matchCall} summaryHref={`${workHref}/sazetak`}
        declarationHref={appHref(base, reviewPath(workPath, "izjava"))} /> },
    { id: "podrijetlo", label: t.tabOrigin, content: <div className={stack.cards}>
      <ProvenanceMap documentId={documentId} call={provenanceCall} matchCall={matchCall} />
      <Composition documentId={documentId} extras={extras} />
      {/* NF5-Q4-RITAM-PREGLED (C13): the raw rhythm of typing, next to the origin it is read with. */}
      <RhythmSection documentId={documentId} call={rhythmCall} />
      {/* NF-NAS-4: the recorded events and their chain, recomputed here; "Provjereno" only with the signed receipt. */}
      <EventLogSection documentId={documentId} call={eventLog} />
      <Notes revision={header.facts.receipt?.version} documentId={documentId} extras={extras} withheld={header.withheld === true || header.facts.studentName === null} />
    </div> },
    { id: "reprodukcija", label: t.tabReplay, content: <div className={stack.cards}>
      {view(t.tabReplay, <>
        <p className="note">{t.replayNote}</p>
        <p><a href={replayLink(`${workHref}/reprodukcija`, "review")}>{t.replayOpen}<LinkArrow /></a></p>
      </>)}
      <Places key={documentId} timelineSlot={timelineSlot} reviewTab={tab} documentId={documentId} reads={reads} replayHref={`${workHref}/reprodukcija`} />
      <SubmittedFileMap key={`${documentId}:datoteka`} documentId={documentId}
        paragraphHref={(id) => replayLink(`${workHref}/reprodukcija`, "review", { kind: "paragraph", id }, "reprodukcija")} />
    </div> },
    { id: "usporedba", label: t.tabCompare, content: view(t.tabCompare, <>
      <p className="note">{t.compareNote}</p>
      <p><a href={`${workHref}/usporedba`}>{t.compareOpen}<LinkArrow /></a></p>
    </>) },
    { id: "izjava", label: t.tabDeclaration, content: <AiDeclarationSection submissionId={documentId} port={declarationPort} /> },
  ];

  // PG-12: on a phone the review keeps to the screen with 44 px controls; PG-11: on paper every view, one under the other.
  return (
    <MobileReview label={x.region} touch="large">
      <div className={styles.review} data-review-print>
        <PageFrame title={headingOf(header)} lede={contextLine(header)} back={{ href: appHref(base, taskPath(header.facts.assignmentId)), label: t.backToTask }}>
          {workPath !== "" && <div className={styles.playback} data-print-hide data-review-playback>
            <div className={styles.replayActions}>
              <a href={`${workHref}/sazetak`}>{t.summaryFull}</a>
              <a className={styles.play} href={replayLink(`${workHref}/reprodukcija`, "review", undefined, tab)}><Icon name="play" />{t.tabReplay}</a>
            </div>
            <div ref={setTimelineSlot} data-review-sessions />
          </div>}
          <div data-review-head>
            <Card level={2} title={t.stateTitle}>
              <div className={styles.strip}>
                <div className={styles.lines}>
                  <p data-review-state>{stateOf(header, region)}</p>
                  <p className="note" data-review-grade><b>{grade.strong}</b> {grade.note}</p>
                  <p className="meta" data-print-hide>{t.stepsNote}</p>
                </div>
                {printedAt !== null && <div className={styles.printOnly} data-print-only>
                  <p className="meta">{x.printedAt(printedAt)}</p>
                  <p className="note">{x.printNotProof}</p>
                </div>}
                <nav aria-label={t.steps} className={styles.steps}>
                  {step(header.facts.previousId, t.prev, "prev")} {step(header.facts.nextId, t.next, "next")}
                </nav>
              </div>
            </Card>
          </div>
          <ExportPanel assignmentId={header.facts.assignmentId} documentId={documentId} student={header.facts.studentName}
            grade={header.grade} deps={exportDeps} beginPdf={beginPdf} interrupted={pendingPdf === documentId} withheld={header.withheld === true} />
          <PanelTabs revealActive label={t.tabsLabel} tabs={tabs} initial={tab} onChange={changeTab} />
          <div data-print-hide><RecordLimits /></div>
          {/* On paper nothing can be opened, so the limits stand there whole. */}
          {printedAt !== null && <div className={styles.printOnly} data-print-limits><RecordLimits open /></div>}
        </PageFrame>
      </div>
    </MobileReview>
  );
}
