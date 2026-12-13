"use client";

import { Card, PageFrame, PageState, PanelTabs, type PanelTab } from "@ductura/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import type { SessionMark } from "@/client/session-marks";
import type { DeclarationPort } from "../../../../../../../src/client/declaration";
import { formatDateTimeHr } from "../../../../../../../src/lib/i18n/hr";
import { appHref } from "@/components/shell/nav";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import { useHost } from "../../../context";
import AiDeclarationSection from "../../ai-declaration/AiDeclarationSection";
import MobileReview from "../../mobile-review/MobileReview";
import type { MatchCall } from "../../provenance/contract";
import ProvenanceMap from "../../provenance/ProvenanceMap";
import type { ProvenanceCall } from "../../provenance/read";
import { isSubmitted } from "../../n06/model";
import type { RhythmCall } from "../../review/rhythm/read";
import RhythmSection from "../../review/rhythm/RhythmSection";
import EventLogSection from "../../review/event-log/EventLogSection";
import { eventLogReader, type EventLogCall } from "../../review/event-log/read";
import ChangesSinceReview from "../../changes-since-review/ChangesSinceReview";
import { teacherDetailChangesPort } from "../../changes-since-review/port";
import ProcessOverview from "./ProcessOverview";
import { PredanoOkvir, type OkvirSlots, type OtherView } from "./predano/okvir";
import { Usporedba } from "./predano/usporedba";
import { OPredaji } from "./predano/o-predaji";
import { n11Port } from "../../n11/port";
import PredajaRail from "./predano/okvir/PredajaRail";
import { okvirMessages as ok } from "./predano/okvir/messages.hr";
import { realExtras, type ReviewExtras } from "./extras";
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
function usePrintedAt(now: () => Date): string | null {
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const before = () => flushSync(() => setAt(formatDateTimeHr(now().toISOString())));
    window.addEventListener("beforeprint", before);
    return () => window.removeEventListener("beforeprint", before);
  }, [now]);
  return at;
}

const NOW = (): Date => new Date();

/**
 * "Pregled rada" (WEB-NUZ-PG; NF-5 PG-1, PG-4, PG-10; prototype screen `pregled`): one place for one work. The
 * header names the course, the assignment, the kind of work, the deadline and the state of the submission; below
 * it the views of the work are tabs. A submitted work opens its first tab in the submitted-work view (predano/okvir), whose strip "Od zadnjeg pregleda" is the existing component and may mark the review state; the shell itself keeps the teacher's reading marks only on this device. The open tab is kept in the address, so "Prethodni/Sljedeći rad" open the
 * other work on the same tab. Read only: nothing here writes, and no mark goes into a grade (the grade is in Merlin and Studomat).
 */
export default function ReviewPage({ documentId, current = ALWAYS, reads: given, matchCall, provenanceCall, rhythmCall, eventLogCall, declarationPort, extras = realExtras, exportDeps, session = null, slots }: {
  documentId: string; current?: () => boolean; reads?: ReviewReads; matchCall?: MatchCall;
  provenanceCall?: ProvenanceCall; rhythmCall?: RhythmCall; eventLogCall?: EventLogCall; declarationPort?: DeclarationPort; extras?: ReviewExtras; exportDeps?: ExportDeps;
  /** The signed-in teacher session of the work page. With it, a submitted work opens in the submitted-work view. */
  session?: SessionMark | null; slots?: OkvirSlots;
}) {
  const { base } = useHost();
  const reads = useMemo(() => given ?? reviewReads(current), [given, current]);
  const eventLog = useMemo(() => eventLogCall ?? eventLogReader(current), [eventLogCall, current]);
  const [read, setRead] = useState<HeaderRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<TabId>(firstTab);
  // "Ostali prikazi" of a submitted work: the header, export and the other views, in place of the shell.
  const [other, setOther] = useState(false);
  const printedAt = usePrintedAt(exportDeps?.now ?? NOW);
  useEffect(() => {
    let live = true;
    setRead(null);
    void reads.header(documentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [reads, documentId, attempt]);

  const workPath = liveWorkHref(documentId) ?? "";
  const workHref = appHref(base, workPath);
  const coursesHref = appHref(base, "/nastavnik/moji-kolegiji");
  const changeTab = (id: string) => {
    const next = tabOf(`?kartica=${id}`);
    setTab(next);
    setOther(false);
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
  const grade = gradeNote(header.grade);
  const submitted = isSubmitted(header.facts);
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
        <p><a href={workHref}>{t.textOpen}</a></p>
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
      <Notes documentId={documentId} extras={extras} />
    </div> },
    { id: "reprodukcija", label: t.tabReplay, content: <div className={stack.cards}>
      {view(t.tabReplay, <>
        <p className="note">{t.replayNote}</p>
        <p><a href={`${workHref}/reprodukcija`}>{t.replayOpen}</a></p>
      </>)}
      <Places documentId={documentId} reads={reads} replayHref={`${workHref}/reprodukcija`} />
    </div> },
    { id: "usporedba", label: t.tabCompare, content: view(t.tabCompare, submitted ? <>
      <p className="note">{t.compareNote}</p>
      <p><a href={`${workHref}/usporedba`}>{t.compareOpen}</a></p>
    </> : <p className="note">{t.compareNotSubmitted}</p>) },
    { id: "izjava", label: t.tabDeclaration, content: <AiDeclarationSection submissionId={documentId} port={declarationPort} /> },
  ];

  // A submitted work opens in the shell, the main surface under the app bar. The live reader is mounted only while
  // the shell is the active surface; the other views and the header below are one step away ("Ostali prikazi").
  const toShell = submitted && session !== null;
  if (toShell && tab === "tekst" && !other) {
    return (
      <MobileReview label={x.region} touch="large">
        <div className={styles.review} data-review-print>
          <PredanoOkvir documentId={documentId} session={session} version={header.facts.receipt?.version ?? null} liveHref={workHref} slots={{
              compare: () => <Usporedba port={n11Port} documentId={documentId} workHref={workHref} replayHref={`${workHref}/reprodukcija`} signInHref={workHref} />,
              receipt: () => <OPredaji documentId={documentId} workHref={workHref} compareHref={`${workHref}/pregled`} replayHref={`${workHref}/reprodukcija`}
                port={n11Port} verifyHref={(path) => appHref(base, path)} />,
              railCard: () => <PredajaRail port={n11Port} documentId={documentId} compareHref={`${workHref}/pregled`}
                when={header.facts.receipt ? formatDateTimeHr(header.facts.receipt.submittedAt) : null} late={header.facts.receipt?.afterDeadline === true} />,
              links: { replay: `${workHref}/reprodukcija` },
              ...slots,
            }} readComments={extras.comments}
            onOtherView={(id: OtherView) => (id === "izvoz" ? setOther(true) : changeTab(id))}
            submission={{
              student: header.facts.studentName ?? "", course: header.context?.course ?? "", title: header.context?.title ?? "",
              submittedAt: header.facts.receipt ? formatDateTimeHr(header.facts.receipt.submittedAt) : null,
              dueAt: header.context?.dueAt ? formatDateTimeHr(header.context.dueAt) : null,
              late: header.facts.receipt?.afterDeadline === true,
            }}
            changes={<ChangesSinceReview key={`changes:${documentId}`} documentId={documentId} port={teacherDetailChangesPort} />} />
        </div>
      </MobileReview>
    );
  }

  // PG-12: on a phone the review keeps to the screen with 44 px controls; PG-11: on paper every view, one under the other.
  return (
    <MobileReview label={x.region} touch="large">
      <div className={styles.review} data-review-print>
        <PageFrame title={headingOf(header)} lede={contextLine(header)} back={{ href: appHref(base, taskPath(header.facts.assignmentId)), label: t.backToTask }}>
          <div data-review-head>
            <Card level={2} title={t.stateTitle}>
              <div className={stack.stack}>
                <p data-review-state>{stateOf(header)}</p>
                <p className="note" data-review-grade><b>{grade.strong}</b> {grade.note}</p>
                {printedAt !== null && <div className={styles.printOnly} data-print-only>
                  <p className="meta">{x.printedAt(printedAt)}</p>
                  <p className="note">{x.printNotProof}</p>
                </div>}
                <nav aria-label={t.steps} className={stack.acts}>
                  {step(header.facts.previousId, t.prev, "prev")} {step(header.facts.nextId, t.next, "next")}
                </nav>
                <p className="meta" data-print-hide>{t.stepsNote}</p>
              </div>
            </Card>
          </div>
          {toShell && <p><button type="button" className="btn secondary" onClick={() => changeTab("tekst")}>{ok.backToWork}</button></p>}
          <ExportPanel assignmentId={header.facts.assignmentId} documentId={documentId} student={header.facts.studentName}
            grade={header.grade} deps={exportDeps} />
          <PanelTabs label={t.tabsLabel} tabs={tabs} initial={tab} selected={tab} onChange={changeTab} />
        </PageFrame>
      </div>
    </MobileReview>
  );
}
