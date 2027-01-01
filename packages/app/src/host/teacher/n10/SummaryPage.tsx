"use client";

// The bar is the replay's own, with the replay's sheet (scoped to `.rp-izvan`).
import "../n09/uzor/stil.ograden.css";

import { Button, Details, Highlight, ListRow, ListRows, Tag } from "@ductura/ui";
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import { summaryMeasures as measure } from "../../shared/work-review/summary-measures.hr";
import { KindIcon } from "../n09/KindIcon";
import { TopBar } from "../n09/TopBar";
import { ImportFiles } from "../work-origin/import-files";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { useBrief } from "./brief";
import Glimpse, { LIMITS_ID } from "./Glimpse";
import { PeriodContext, PeriodLine, WholeWork, type Period } from "../work-overview/period";
import { PlaceFilterContext, type PlaceFilter } from "../work-origin/place-filter";
import { replayLink, sessionLink, type ReplayOrigin, type ReplayTarget } from "../../shared/replay-entry/entry";
import type { ChangeAt, EventAt } from "../work-overview/change-at";
import { ProcessPerspective } from "../../../../../../src/components/summary/ProcessPerspective";
import { overviewHr } from "../../../../../../src/components/summary/ProcessSummaryView.messages.hr";
import { declaredGapMinute, gapCount, inOrder, observedGapMeta, stepsNotReceivedLine, stepsNotReceivedMeta, stepsNotReceivedOf, zagrebPair } from "../../../../../../src/components/summary/steps-not-received";
import { goToSignIn } from "../../../../../../src/client/api";
import { zagrebOffset } from "../../../../../../src/lib/i18n/zagreb";
import { PlainPanels, Kv, WorkPanel, workPageStyles as styles } from "../../shared/work-page/WorkPage";
import local from "./SummaryPage.module.css";
import { useTaskCrumb, type WorkContext } from "../n06/task-context";
import {
  assistantTransfers, at, characters, charactersGenitive, declaredAt, duration, isEmpty, loadSummary, measuredLine, minutesGenitive,
  period, rulesLine, segmentLine, sessionLine, sessionsCount, sessionsGenitive, versionLines, type N10Note, type N10Port, type N10Read, type FacultyComparison,
  type ThresholdState,
} from "./model";
import { originText } from "../../shared/provenance/origin-messages.hr";
import type { ThresholdKind } from "../../shared/provenance/origin";
import ProvenanceMap from "../../shared/provenance/ProvenanceMap";
import { n10Messages as text } from "./messages.hr";
import { PasteStoryLines, useExplanations } from "./PasteStory";

/** Scrolls to a place of this page, opening what it is folded in, and moves the focus there (prototype `act:jump`). */
function jump(id: string) {
  const target = document.getElementById(id);
  if (target === null) return;
  const inner = target.querySelector<HTMLDetailsElement>(":scope > details");
  if (inner) inner.open = true;
  for (let box = target.closest("details"); box; box = box.parentElement?.closest("details") ?? null) box.open = true;
  target.setAttribute("tabindex", "-1");
  // A part of a fold opened just now takes neither the focus nor the scroll until the browser has drawn it.
  const go = (left: number) => {
    target.scrollIntoView({ block: "center" });
    target.focus();
    if (document.activeElement !== target && left > 0) requestAnimationFrame(() => go(left - 1));
  };
  go(10);
  hold(target);
}

let release = () => {};

/** Keeps the place in the middle while what stands above it still fills in, until the reader acts or a few seconds pass. */
function hold(target: HTMLElement) {
  release();
  if (typeof ResizeObserver === "undefined") return;
  const sizes = new ResizeObserver(() => target.scrollIntoView({ block: "center" }));
  for (let box = target.parentElement; box; box = box.parentElement) sizes.observe(box);
  const acts = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const timer = setTimeout(() => release(), 3000);
  release = () => {
    clearTimeout(timer);
    sizes.disconnect();
    for (const act of acts) removeEventListener(act, release, true);
    release = () => {};
  };
  for (const act of acts) addEventListener(act, release, true);
}

/** One handler for every in-page link marked `data-jump`, so the shared parts of the page need none of their own. */
export function onJump(event: MouseEvent) {
  const link = (event.target as Element).closest("a[data-jump]");
  if (link === null) return;
  event.preventDefault();
  jump(link.getAttribute("href")!.slice(1));
}

const GAPS = "sm-praznine";

/** A figure that the page explains further down: a link there, or plain text when that part is not on the page. */
const Explained = ({ to, children }: { to: string | null; children: ReactNode }) =>
  to === null ? <>{children}</> : <a href={`#${to}`} data-jump="">{children}</a>;

/**
 * The way from a claim to the replay. It says "Prikaži mjesto u radu" only for the very change; a minute alone finds the
 * session around it ("Potraži sesiju"); without a place there is no link.
 */
function Moment({ replayHref, name, target, label, from = "summary" }: { replayHref: string | null; name: string; target: ReplayTarget; label?: string; from?: ReplayOrigin }) {
  if (replayHref === null) return null;
  const href = replayLink(replayHref, from, target);
  // A time the replay cannot take gives its plain address, which is no way to this claim.
  if (href === replayLink(replayHref, from)) return null;
  const words = label ?? (target.kind === "step" ? text.jump : text.findSession);
  return <a href={href} aria-label={`${words}, ${name}`}>{words}</a>;
}

/** The very change of a paste or a transfer once the record names exactly one, else the session around its minute. */
function eventTarget(changeAt: ChangeAt | null, event: EventAt): ReplayTarget {
  const index = changeAt?.(event) ?? null;
  return index === null ? { kind: "place", at: event.from } : { kind: "step", index };
}

const Unavailable = () => <p className="meta">{text.unavailable}</p>;

/** `.sb-state` of the prototype's `summary()`: a ruled section whose heading row says how the fact is known (R-27). */
function Section({ title, basis = "observed", id, children }: { title: string; basis?: "observed" | "derived" | "declared" | null; id?: string; children: ReactNode }) {
  return (
    <section className={`${styles.state} ${local.roomy}`} id={id}>
      {basis ? <div className={styles.ev}><h2>{title}</h2><Tag>{text[basis]}</Tag></div> : <h2>{title}</h2>}
      {children}
    </section>
  );
}

/** A recorded segment (paste or transfer): its line, the note under it, and the way to it; the section heading carries the tag. */
function Entry({ line, note, way }: { line: string; note: ReactNode; way: ReactNode }) {
  return <ListRow name={line} meta={note} action={way} />;
}

function NotesSection({ notes }: { notes: readonly N10Note[] | undefined }) {
  return (
    <Section title={text.notesTitle} basis={notes?.length ? "declared" : null}>
      {notes === undefined ? <Unavailable /> : notes.length === 0 ? <p>{text.notesEmpty}</p> : (
        <>
          <ListRows label={text.notesTitle}>{notes.map((note) => <ListRow key={note.id} name={note.text}
            meta={note.selfReport ? `${at(note.createdAt)}, ${text.notesSelfReport(note.selfReport.revision)}` : at(note.createdAt)} />)}</ListRows>
          <p className="meta">{notes.some((note) => note.selfReport) ? text.notesNoteLater : text.notesNote}</p>
        </>
      )}
    </Section>
  );
}

const KIND_LABEL: Record<ThresholdKind, string> = {
  assistant_inserted: originText.kindAssistantInserted,
  assistant_match: originText.kindAssistantMatch,
  imported_file: originText.kindImportedFile,
  pasted_known: originText.kindPastedKnown,
  pasted_unknown: originText.kindPastedUnknown,
};
const STATE_LABEL: Record<ThresholdState, string> = { in_line: text.rulesInLine, for_review: text.rulesForReview, exceeded: text.rulesExceeded };

/** P-1 rule 12: one of three labels per kind, in the order of the closed list, no ranking; X and Y beside it when sent (NF-NAS-6B). */
function FacultyRules({ comparison }: { comparison: FacultyComparison }) {
  const { rows } = comparison;
  const basis = rulesLine(comparison);
  return (
    <Section title={text.rulesTitle} basis="derived">
      {basis !== null && <p className="note" data-rules-basis>{basis}</p>}
      {rows.length > 0 && <p className="note">{text.rulesNotice}</p>}
      {rows.length > 0 && <p className="meta">{text.rulesMethod} {text.rulesLimits}</p>}
      {rows.length > 0 && <ListRows label={text.rulesTitle}>{rows.map((row) => (
        <li key={row.origin} className={local.rule} data-origin={row.origin}>
          <b>{KIND_LABEL[row.origin]}</b>
          <Tag>{STATE_LABEL[row.state]}</Tag>
          {measuredLine(row) !== null && <span className={local.measured}>{measuredLine(row)}</span>}
          {/* The line says the two numbers; the bar only draws them. */}
          {row.measuredPercent !== undefined && row.thresholdPercent !== undefined && (
            <i aria-hidden="true" style={{ "--x": `${Math.min(100, row.measuredPercent)}%`, "--y": `${Math.min(100, row.thresholdPercent)}%` } as CSSProperties} />
          )}
        </li>
      ))}</ListRows>}
    </Section>
  );
}

/** What the replay's record knows beyond the summary: the change of an event and the first change of a session. */
type Known = { changeAt: ChangeAt | null; firsts: ReadonlyMap<string, number> | null };

function Sections({ documentId, read, replayHref, record, overview }: {
  documentId: string; read: Extract<N10Read, { kind: "ready" }>; replayHref: string | null; record: Known;
  /** The id of "Kako je rad nastao" above, when it is on the page. */
  overview: string | null;
}) {
  const { summary, details, versions } = read;
  const { sessions, pastes, gaps } = summary;
  const hasGaps = gapCount(summary) > 0;
  const steps = stepsNotReceivedOf(summary);
  const gapLine = (g: (typeof gaps.items)[number]) => {
    if (!inOrder(g.previousEndedAt, g.nextStartedAt)) return text.gapBefore(at(g.nextStartedAt));
    const pair = zagrebPair(g.previousEndedAt, g.nextStartedAt, at, declaredAt);
    return text.gap(pair.from, pair.to);
  };
  const span = period(sessions.items);
  const bounds = span && zagrebPair(span.from, span.to, at, declaredAt);
  const versionList = versions === null ? null : versionLines(versions);
  const transfers = details === null ? null : assistantTransfers(details);
  const savedAt = new Map(versions?.map((v) => [v.revision, v.savedMinute]));
  const inSession = (minute: string) => sessions.items.some((x) => x.from <= minute && minute <= x.to);
  const explanations = useExplanations(documentId, record.changeAt?.story !== undefined && pastes.listed.length > 0);
  return (
    <>
      <RecordState read={read} />
      <Section title={text.periodTitle}>
        {span === null || bounds === null ? <Unavailable /> : (
          <>
            <Kv label={text.periodFirst}>{bounds.from} <Moment replayHref={replayHref} name={text.periodFirst} target={{ kind: "place", at: span.from }} /></Kv>
            <Kv label={text.periodLast}>{bounds.to} <Moment replayHref={replayHref} name={text.periodLast} target={{ kind: "place", at: span.to }} /></Kv>
          </>
        )}
      </Section>
      <Section title={text.sessionsTitle}>
        <Kv label={text.sessionsLabel}><Explained to={overview}>{sessionsCount(sessions.count)}</Explained></Kv>
        <p className="meta">{measure.sessions} {text.sessionsMeta(minutesGenitive(sessions.breakAboveMinutes), gaps.items.length > 0)}</p>
        <Details summary={text.sessionsList} data-row="">
          <ListRows label={text.sessionsList}>{sessions.items.map((x, i) => {
            const first = record.firsts?.get(x.from);
            return <ListRow key={i} name={sessionLine(x)}
              action={replayHref && (first === undefined
                ? <Moment replayHref={replayHref} name={sessionLine(x)} target={{ kind: "place", at: x.from }} />
                : <a aria-label={text.replayLabel(sessionLine(x))} href={sessionLink(replayHref, "summary", x.from, first)}>{text.replay}</a>)} />;
          })}</ListRows>
        </Details>
      </Section>
      <Section title={text.activeTitle} basis={details && "derived"}>
        {details === null ? <Unavailable /> : <Kv label={text.activeLabel(sessionsGenitive(sessions.count))}><Explained to={overview}>{duration(details.activeEditingMinutes)}</Explained></Kv>}
        {details !== null && <p className="note">{text.activeNote}</p>}
      </Section>
      <Section title={text.versionsTitle}>
        {versionList !== null && <p className="meta">{measure.submissions}</p>}
        {versionList === null ? <Unavailable /> : versionList.length === 0 ? <p className="meta">{text.versionsEmpty}</p>
          : <ListRows label={text.versionsTitle}>{versionList.map((v) => {
            const saved = savedAt.get(v.revision);
            // A version saved (or a gap starting) outside every session has no moment of writing to show.
            return <ListRow key={v.revision} name={v.line} action={saved && inSession(saved)
              ? <Moment replayHref={replayHref} name={v.line} target={{ kind: "place", at: saved }} /> : null} />;
          })}</ListRows>}
      </Section>
      <Section title={text.pastesTitle} basis={pastes.listed.length > 0 ? "observed" : null}>
        {pastes.listed.length === 0 ? <p className="meta">{text.pastesEmpty}</p> : (
          <ListRows label={text.pastesTitle}>{pastes.listed.map((p, i) => (
            <Entry key={i} line={`${segmentLine(p.at)}, ${characters(p.characters)}`}
              note={<>{text.sourceNotObserved}<PasteStoryLines changeAt={record.changeAt} event={{ kind: "paste", ...p.at, characters: p.characters }}
                name={segmentLine(p.at)} replayHref={replayHref} explanations={explanations} /></>}
              way={<Moment replayHref={replayHref} name={segmentLine(p.at)}
                target={eventTarget(record.changeAt, { kind: "paste", ...p.at, characters: p.characters })} />} />
          ))}</ListRows>
        )}
        <p className="meta">{measure.pastes} {text.pastesMeta(charactersGenitive(pastes.listedAboveCharacters))}</p>
      </Section>
      <Section title={text.assistantTitle} basis={(transfers?.length ?? 0) > 0 ? "observed" : null}>
        {transfers === null ? <Unavailable /> : transfers.length === 0 ? <p className="meta">{text.assistantEmpty}</p> : (
          <ListRows label={text.assistantTitle}>{transfers.map((t, i) => (
            <Entry key={i} line={segmentLine(t)}
              note={text.assistantDetailsMissing} way={<Moment replayHref={replayHref} name={segmentLine(t)}
                target={eventTarget(record.changeAt, { kind: "assistant", ...t })} />} />
          ))}</ListRows>
        )}
        <p className="meta">{text.assistantNote}{transfers !== null && ` ${measure.transfers}`}</p>
      </Section>
      <Section title={text.gapsTitle} id={GAPS} basis={steps.length === 0 ? "observed" : gaps.items.length === 0 ? "declared" : null}>
        {hasGaps ? (
          <ListRows label={text.gapsTitle}>{[...gaps.items.map((g, i) => (
            <ListRow key={i} name={gapLine(g)} meta={observedGapMeta(text.gapWhy, steps.length > 0)}
              action={inSession(g.previousEndedAt)
              ? <Moment replayHref={replayHref} name={gapLine(g)} target={{ kind: "place", at: g.previousEndedAt }} /> : null} />
          )), ...steps.map((step, i) => {
            const line = stepsNotReceivedLine(step, declaredAt, zagrebOffset);
            const minute = declaredGapMinute(step);
            return <ListRow key={`steps:${i}`} name={line} meta={stepsNotReceivedMeta(step.interruption)}
              action={inSession(minute) ? <Moment replayHref={replayHref} name={line} target={{ kind: "place", at: minute }} /> : null} />;
          })]}</ListRows>
        )
          : <p>{text.gapsNone}</p>}
      </Section>
      <NotesSection notes={read.notes} />
    </>
  );
}

/**
 * DIZ-MIRNO-SAZETAK: the one highlighted surface of this detail page is the state of the record (complete or with
 * gaps). R-27: the state is derived from both lists. Each gap keeps its own kind of evidence.
 */
function RecordState({ read }: { read: Extract<N10Read, { kind: "ready" }> }) {
  const { summary } = read;
  return (
    <div className={local.state} data-record-state={summary.recordState}>
      <Highlight label={text.stateTitle}
        title={<>{gapCount(summary) > 0 ? text.stateGaps : text.stateComplete} <Tag>{text.derived}</Tag></>}
        meta={text.stateUnchanged} />
    </div>
  );
}

function Row({ name, value, basis, children }: {
  name: string; value: ReactNode; basis: "observed" | "derived" | null; children?: ReactNode;
}) {
  return <div className={local.row}>
    <b>{name}</b>
    <span>{value}{basis && <> <Tag>{text[basis]}</Tag></>}</span>
    {children}
  </div>;
}

/** The rows of "O zapisu" the student reads too, from the same answers; `replayHref`, when given, adds the links. */
export function RecordRows({ summary, notes, replayHref, from, gapsId = GAPS }: Pick<Extract<N10Read, { kind: "ready" }>, "summary" | "notes"> & {
  replayHref?: string | null; from?: ReplayOrigin;
  /** Null where the page has no list of the gaps. */
  gapsId?: string | null;
}) {
  const gaps = gapCount(summary);
  const span = period(summary.sessions.items);
  const bounds = span && zagrebPair(span.from, span.to, at, declaredAt);
  const integrity = gaps === 0 ? text.noGaps : text.gapCount(gaps);
  return (
    <>
      {isEmpty(summary) ? <Row name={text.integrity} value={text.empty} basis={null} /> : (
        <Row name={text.integrity} basis="derived" value={replayHref === undefined ? integrity : <Explained to={gapsId}>{integrity}</Explained>}>
          <p>{gaps === 0 ? text.stateComplete : text.stateGaps} {text.stateUnchanged} {measure.gaps}</p>
        </Row>
      )}
      <Row name={text.firstAndLast} basis={bounds && "observed"}
        value={bounds === null ? text.unavailable : `${bounds.from}, ${bounds.to}`}><p>{bounds && ` ${measure.period} `}{text.zagrebTime}{span !== null && replayHref !== undefined && <>
        {" "}<Moment replayHref={replayHref} name={text.periodFirst} target={{ kind: "place", at: span.from }} label={text.findFirstSession} from={from} />
        {" "}<Moment replayHref={replayHref} name={text.periodLast} target={{ kind: "place", at: span.to }} label={text.findLastSession} from={from} />
      </>}</p></Row>
      <Row name={text.notesTitle} basis={notes === undefined ? null : "derived"}
        value={notes === undefined ? text.notesUnread : notes.length === 0 ? text.notesNone : notes.length}>
        {notes !== undefined && <p>{measure.notes}</p>}
      </Row>
    </>
  );
}

/** "O zapisu": what the page knows about the record itself, one row each, then what it cannot show and all the data. */
function AboutRecord({ read, replayHref, children }: { read: Extract<N10Read, { kind: "ready" }>; replayHref: string | null; children: ReactNode }) {
  const { summary, notes } = read;
  return (
    <section className={local.about} aria-labelledby="o-zapisu">
      <h2 id="o-zapisu">{text.aboutTitle}</h2>
      <RecordRows summary={summary} notes={notes} replayHref={replayHref} />
      {children}
    </section>
  );
}

/** The replay's top bar with the two ways off this page; the teacher's side bar is not shown beside it. */
function Bar({ work, workHref, replayHref }: { work: string | undefined; workHref: string; replayHref: string | null }) {
  return (
    <div className={`rp-izvan ${local.bar}`}>
      <TopBar title={text.title} work={work ?? null} links={<>
        {replayHref !== null && <a className="q" aria-label={text.replay} href={replayLink(replayHref, "summary")}><KindIcon name="play" /><span>{text.replay}</span></a>}
        <a className="q zatvori" aria-label={text.backToWork} href={workHref}><KindIcon name="close" /><span>{text.backToWork}</span></a>
      </>} />
    </div>
  );
}

/**
 * N-10 "Sažetak procesa" as its own page (WEB-2157). Daniel 24. 12. 2026.: the figures and how the work came about across the
 * page; behind "Svi podaci" the summary on the left and, on the right, the origin map
 * (`map`, N-10 br. 18; not part of this task). Every claim about how the work came about leads to its moment in the
 * replay, its session, or the part of this page that explains it (R-53). There is no role prop: the summary is the one the student sees (PRODUCT §5 rule 5).
 */
/* The width at which the replay's bar drops the line under its title. */
const PHONE = "(max-width: 900px)";
const phoneSubscribe = (notify: () => void) => { const q = window.matchMedia?.(PHONE); q?.addEventListener("change", notify); return () => q?.removeEventListener("change", notify); };
const phoneNow = () => window.matchMedia?.(PHONE).matches ?? false;

export default function SummaryPage({ port, documentId, workHref, signInHref, replayHref = null, map, changeAt = null, firsts = null, task, header = null, after = null, digest, below, aside, about }: {
  port: N10Port; documentId: string; workHref: string; signInHref: string; replayHref?: string | null; map?: ReactNode;
  /** From the replay's record once it is read and verified: exact places instead of the session around a minute. */
  changeAt?: ChangeAt | null; firsts?: ReadonlyMap<string, number> | null;
  task?: (documentId: string) => Promise<WorkContext | null>;
  /** Daniel 9. 12.: the whole width above the summary ("Kako je rad nastao", moved here from the live work). */
  header?: ReactNode | ((read: Extract<N10Read, { kind: "ready" }>) => ReactNode);
  /** The assignment the numbers are of, shown with the first of them (R-172). */
  about?: ReactNode;
  /** Under the origin map (what the record cannot show). */
  after?: ReactNode;
  /** NTE-RS-1: the whole width above everything, from the summary already read ("Sažetak rada na jednoj stranici"). */
  digest?: (read: Extract<N10Read, { kind: "ready" }>) => ReactNode;
  /** Under the header, from the summary already read (where the text is from, what to talk about). */
  below?: (read: Extract<N10Read, { kind: "ready" }>) => ReactNode;
  /** "Kako je rad nastao": the places of the record, beside the page on a desktop and at its end on a phone. */
  aside?: (read: Extract<N10Read, { kind: "ready" }>) => ReactNode;
}) {
  // F4-NAS-R12: the student, the kind of work and the assignment's title above the summary.
  const crumb = useTaskCrumb(documentId, task);
  const phone = useSyncExternalStore(phoneSubscribe, phoneNow, () => false);
  const short = useBrief(documentId);
  const [read, setRead] = useState<N10Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [chosen, choose] = useState<PlaceFilter>("all");
  const [period, choosePeriod] = useState<Period | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    choose("all");
    choosePeriod(null);
    void loadSummary(port, documentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(signInHref);
      setRead(next);
    });
    return () => { live = false; };
  }, [port, documentId, attempt, signInHref]);

  let body: ReactNode;
  if (read === null || read.kind === "signedOut") {
    body = <WorkPanel id="pg-h" level={2} title={text.title} busy><p className="note" role="status">{text.loading}</p><div className="skel w80" /><div className="skel w60" /><div className="skel w40" /></WorkPanel>;
  } else if (read.kind === "unavailable") {
    body = (
      <WorkPanel id="pg-h" level={2} title={text.title}>
        <p className="note" role="alert">{text.error}</p>
        <div className={styles.acts}><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
      </WorkPanel>
    );
  } else if (read.kind === "notFound") body = <WorkPanel id="pg-h" level={2} title={text.title}><p className="note" role="alert">{text.notFound}</p></WorkPanel>;
  else if (read.kind === "empty") {
    body = (
      <WorkPanel id="pg-h" level={2} title={text.title}>
        <div data-record-state="insufficient">
          <p role="status"><strong>{text.empty}</strong></p>
          <p className="note">{text.emptyReason}</p>
        </div>
        {read.thresholds === undefined ? null : <FacultyRules comparison={read.thresholds} />}
        {read.notes === undefined || read.notes.length === 0 ? null : <NotesSection notes={read.notes} />}
      </WorkPanel>
    );
  }
  else {
    body = (
      <PlaceFilterContext.Provider value={{ chosen, choose }}>
        <PeriodContext.Provider value={{ period, choosePeriod }}>
        <ImportFiles documentId={documentId} needed={read.details?.keyEvents.some((e) => e.kind === "import") ?? false}>
        <div className={local.page} data-brief={short.brief ? "" : undefined} onClickCapture={short.onLink} onClick={onJump}>
          <PlainPanels.Provider value={true}>
          <div className={local.main}>
            <div className={local.lead}>
              {/* The heading of the region below names it for a screen reader. */}
              <p className={local.title} aria-hidden="true">{text.heading}</p>
              {/* On a phone the bar has no room for it, so it stands here instead: once in the document either way. */}
              {phone && crumb !== undefined && <p className={local.who}>{crumb}</p>}
              <ProcessPerspective initial="teacher" captions={{ student: overviewHr.summaryCaptions.student, teacher: "" }}>{text.intro}</ProcessPerspective>
            </div>
            <Glimpse summary={read.summary} details={read.details} replayHref={replayHref} changeAt={changeAt} about={about} versions={read.versions} />
            {digest !== undefined && <div className={local.figures}><WholeWork />{digest(read)}</div>}
            <button type="button" className={`btn secondary ${local.more}`} aria-expanded={!short.brief} onClick={short.toggle}>{short.brief ? text.briefMore : text.briefLess}</button>
            {header !== null && <div className={local.overview}>{typeof header === "function" ? header(read) : header}</div>}
            {read.thresholds === undefined ? null : <><WholeWork /><FacultyRules comparison={read.thresholds} /></>}
            {below !== undefined && <><WholeWork />{below(read)}</>}
            <WholeWork />
            <AboutRecord read={read} replayHref={replayHref}>
              <div id={LIMITS_ID}><RecordLimits /></div>
              <details id="sm-svi" className={local.all}>
                <summary><b>{text.allData}</b><span>{text.allDataNote}</span></summary>
                <div className={local.two}>
                  <WorkPanel id="sm-h" level={2} title={text.title}><Sections documentId={documentId} read={read} replayHref={replayHref} record={{ changeAt, firsts }} overview={header === null ? null : "kako-je-nastao"} /></WorkPanel>
                  {after === null ? map ?? <ProvenanceMap documentId={documentId} /> : <div className={local.side}>{map ?? <ProvenanceMap documentId={documentId} />}{after}</div>}
                </div>
              </details>
            </AboutRecord>
          </div>
          </PlainPanels.Provider>
          {aside !== undefined && <aside className={local.aside}>{aside(read)}</aside>}
        </div>
        </ImportFiles>
        <PeriodLine />
        </PeriodContext.Provider>
      </PlaceFilterContext.Provider>
    );
  }
  return <div className={local.wrap}>
    <Bar work={phone ? undefined : crumb} workHref={workHref} replayHref={replayHref} />
    <div className={local.body}>
      {phone && crumb !== undefined && read?.kind !== "ready" && <p className={local.who}>{crumb}</p>}
      {body}
      {read !== null && read.kind !== "ready" && read.kind !== "signedOut" && read.kind !== "notFound" && <RecordLimits />}
    </div>
  </div>;
}
