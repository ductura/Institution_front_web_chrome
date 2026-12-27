"use client";

// The bar is the replay's own, with the replay's sheet (scoped to `.rp-izvan`).
import "../n09/uzor/stil.ograden.css";

import { Button, Details, Highlight, ListRow, ListRows, Tag } from "@ductura/ui";
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { KindIcon } from "../n09/KindIcon";
import { TopBar } from "../n09/TopBar";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { replayLink } from "../../shared/replay-entry/entry";
import { ProcessPerspective } from "../../../../../../src/components/summary/ProcessPerspective";
import { overviewHr } from "../../../../../../src/components/summary/ProcessSummaryView.messages.hr";
import { goToSignIn } from "../../../../../../src/client/api";
import { PlainPanels, Kv, WorkPanel, workPageStyles as styles } from "../../shared/work-page/WorkPage";
import local from "./SummaryPage.module.css";
import { useTaskCrumb, type WorkContext } from "../n06/task-context";
import {
  assistantAnchor, assistantTransfers, at, atEdge, characters, charactersGenitive, duration, loadSummary, measuredLine, minutesGenitive, pasteAnchor,
  period, rulesLine, segmentLine, sessionLine, sessionsCount, sessionsGenitive, versionLines, type N10Note, type N10Port, type N10Read, type FacultyComparison,
  type ThresholdState,
} from "./model";
import { originText } from "../../shared/provenance/origin-messages.hr";
import type { ThresholdKind } from "../../shared/provenance/origin";
import ProvenanceMap from "../../shared/provenance/ProvenanceMap";
import { n10Messages as text } from "./messages.hr";

/** Scrolls to an anchor of the origin map and moves the focus there (prototype `act:jump`). */
function jump(id: string) {
  const target = document.getElementById(id);
  if (target === null) return;
  target.scrollIntoView({ block: "center" });
  target.setAttribute("tabindex", "-1");
  target.focus();
}

function Jump({ id, anchors }: { id: string; anchors: ReadonlySet<string> }) {
  if (!anchors.has(id)) return null;
  return <a href={`#${id}`} onClick={(event) => { event.preventDefault(); jump(id); }}>{text.jump}</a>;
}

const Unavailable = () => <p className="meta">{text.unavailable}</p>;

/** `.sb-state` of the prototype's `summary()`: a ruled section whose heading row says how the fact is known (R-27). */
function Section({ title, basis = "observed", children }: { title: string; basis?: "observed" | "derived" | "declared" | null; children: ReactNode }) {
  return (
    <section className={`${styles.state} ${local.roomy}`}>
      {basis ? <div className={styles.ev}><h2>{title}</h2><Tag>{text[basis]}</Tag></div> : <h2>{title}</h2>}
      {children}
    </section>
  );
}

/** A recorded segment (paste or transfer): its line, the note under it, and the jump link; the section heading carries the tag. */
function Entry({ line, note, jump }: { line: string; note: string; jump: ReactNode }) {
  return <ListRow name={line} meta={note} action={jump} />;
}

function NotesSection({ notes }: { notes: readonly N10Note[] | undefined }) {
  return (
    <Section title={text.notesTitle} basis={notes?.length ? "declared" : null}>
      {notes === undefined ? <Unavailable /> : notes.length === 0 ? <p>{text.notesEmpty}</p> : (
        <>
          <ListRows label={text.notesTitle}>{notes.map((note) => <ListRow key={note.id} name={note.text} meta={at(note.createdAt)} />)}</ListRows>
          <p className="meta">{text.notesNote}</p>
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
          {measuredLine(row) !== null && <span className={local.measured}>{atEdge(row) ? `${measuredLine(row)}. ${text.rulesAtEdge}` : measuredLine(row)}</span>}
          {/* The line says the two numbers; the bar only draws them. */}
          {row.measuredPercent !== undefined && row.thresholdPercent !== undefined && (
            <i aria-hidden="true" style={{ "--x": `${Math.min(100, row.measuredPercent)}%`, "--y": `${Math.min(100, row.thresholdPercent)}%` } as CSSProperties} />
          )}
        </li>
      ))}</ListRows>}
    </Section>
  );
}

function Sections({ read, anchors, replayHref }: { replayHref: string | null; read: Extract<N10Read, { kind: "ready" }>; anchors: ReadonlySet<string> }) {
  const { summary, details, versions } = read;
  const { sessions, pastes, gaps } = summary;
  const hasGaps = gaps.items.length > 0;
  const span = period(sessions.items);
  const versionList = versions === null ? null : versionLines(versions);
  const transfers = details === null ? null : assistantTransfers(details);
  return (
    <>
      <RecordState read={read} />
      <Section title={text.periodTitle}>
        {span === null ? <Unavailable /> : (
          <>
            <Kv label={text.periodFirst}>{at(span.from)}</Kv>
            <Kv label={text.periodLast}>{at(span.to)}</Kv>
          </>
        )}
      </Section>
      <Section title={text.sessionsTitle}>
        <Kv label={text.sessionsLabel}>{sessionsCount(sessions.count)}</Kv>
        <p className="meta">{text.sessionsMeta(minutesGenitive(sessions.breakAboveMinutes), hasGaps)}</p>
        <Details summary={text.sessionsList}>
          <ListRows label={text.sessionsList}>{sessions.items.map((s, i) => (
            <ListRow key={i} name={sessionLine(s)}
              action={replayHref && <a aria-label={text.replayLabel(sessionLine(s))}
                href={replayLink(replayHref, "summary", { kind: "session", at: s.from })}>{text.replay}</a>} />
          ))}</ListRows>
        </Details>
      </Section>
      <Section title={text.activeTitle} basis={details && "derived"}>
        {details === null ? <Unavailable /> : <Kv label={text.activeLabel(sessionsGenitive(sessions.count))}>{duration(details.activeEditingMinutes)}</Kv>}
        <p className="note">{text.activeNote}</p>
      </Section>
      <Section title={text.versionsTitle}>
        {versionList === null ? <Unavailable /> : versionList.length === 0 ? <p className="meta">{text.versionsEmpty}</p>
          : <ListRows label={text.versionsTitle}>{versionList.map((v) => <ListRow key={v.revision} name={v.line} />)}</ListRows>}
      </Section>
      <Section title={text.pastesTitle} basis={pastes.listed.length > 0 ? "observed" : null}>
        {pastes.listed.length === 0 ? <p className="meta">{text.pastesEmpty}</p> : (
          <ListRows label={text.pastesTitle}>{pastes.listed.map((p, i) => (
            <Entry key={i} line={`${segmentLine(p.at)}, ${characters(p.characters)}`}
              note={text.sourceNotObserved} jump={<Jump id={pasteAnchor(i)} anchors={anchors} />} />
          ))}</ListRows>
        )}
        <p className="meta">{text.pastesMeta(charactersGenitive(pastes.listedAboveCharacters))}</p>
      </Section>
      <Section title={text.assistantTitle} basis={(transfers?.length ?? 0) > 0 ? "observed" : null}>
        {transfers === null ? <Unavailable /> : transfers.length === 0 ? <p className="meta">{text.assistantEmpty}</p> : (
          <ListRows label={text.assistantTitle}>{transfers.map((t, i) => (
            <Entry key={i} line={segmentLine(t)}
              note={text.assistantDetailsMissing} jump={<Jump id={assistantAnchor(i)} anchors={anchors} />} />
          ))}</ListRows>
        )}
        <p className="meta">{text.assistantNote}</p>
      </Section>
      <Section title={text.gapsTitle}>
        {hasGaps ? (
          <ListRows label={text.gapsTitle}>{gaps.items.map((g, i) => (
            <ListRow key={i} name={text.gap(at(g.previousEndedAt), at(g.nextStartedAt))} meta={text.gapWhy} />
          ))}</ListRows>
        )
          : <p>{text.gapsNone}</p>}
      </Section>
      <NotesSection notes={read.notes} />
    </>
  );
}

/**
 * DIZ-MIRNO-SAZETAK: the one highlighted surface of this detail page is the state of the record (complete or with
 * gaps), the single fact a reader needs first. The wording is the data's own: the same two lines as before.
 */
function RecordState({ read }: { read: Extract<N10Read, { kind: "ready" }> }) {
  const { summary } = read;
  return (
    <div className={local.state} data-record-state={summary.recordState}>
      <Highlight label={text.stateTitle} title={summary.gaps.items.length > 0 ? text.stateGaps : text.stateComplete} meta={text.stateUnchanged} />
    </div>
  );
}

function Row({ name, value, children }: { name: string; value: ReactNode; children?: ReactNode }) {
  return <div className={local.row}><b>{name}</b><span>{value}</span>{children}</div>;
}

/** The rows of "O zapisu" the student reads too, from the same answers. */
export function RecordRows({ summary, notes }: Pick<Extract<N10Read, { kind: "ready" }>, "summary" | "notes">) {
  const gaps = summary.gaps.items.length;
  const span = period(summary.sessions.items);
  return (
    <>
      <Row name={text.integrity} value={gaps === 0 ? text.noGaps : text.gapCount(gaps)}>
        <p>{gaps === 0 ? text.stateComplete : text.stateGaps} {text.stateUnchanged}</p>
      </Row>
      <Row name={text.firstAndLast} value={span === null ? text.unavailable : `${at(span.from)}, ${at(span.to)}`}><p>{text.zagrebTime}</p></Row>
      <Row name={text.notesTitle} value={notes === undefined ? text.notesUnread : notes.length === 0 ? text.notesNone : notes.length} />
    </>
  );
}

/** "O zapisu": what the page knows about the record itself, one row each, then what it cannot show and all the data. */
function AboutRecord({ read, children }: { read: Extract<N10Read, { kind: "ready" }>; children: ReactNode }) {
  const { summary, notes } = read;
  return (
    <section className={local.about} aria-labelledby="o-zapisu">
      <h2 id="o-zapisu">{text.aboutTitle}</h2>
      <RecordRows summary={summary} notes={notes} />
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
 * (`map`, N-10 br. 18; not part of this task). "Prikaži mjesto u radu" is offered only for an anchor the map
 * reports in `anchors`. There is no role prop: the summary is the one the student sees (PRODUCT §5 rule 5).
 */
/* The width at which the replay's bar drops the line under its title. */
const PHONE = "(max-width: 900px)";
const phoneSubscribe = (notify: () => void) => { const q = window.matchMedia?.(PHONE); q?.addEventListener("change", notify); return () => q?.removeEventListener("change", notify); };
const phoneNow = () => window.matchMedia?.(PHONE).matches ?? false;

export default function SummaryPage({ port, documentId, workHref, signInHref, replayHref = null, map, anchors = new Set(), task, header = null, after = null, digest, below, aside }: {
  port: N10Port; documentId: string; workHref: string; signInHref: string; replayHref?: string | null; map?: ReactNode; anchors?: ReadonlySet<string>;
  task?: (documentId: string) => Promise<WorkContext | null>;
  /** Daniel 9. 12.: the whole width above the summary ("Kako je rad nastao", moved here from the live work). */
  header?: ReactNode;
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
  const [read, setRead] = useState<N10Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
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
        {read.notes === undefined || read.notes.length === 0 ? null : <NotesSection notes={read.notes} />}
      </WorkPanel>
    );
  }
  else {
    body = (
        <div className={local.page}>
          <PlainPanels.Provider value={true}>
          <div className={local.main}>
            <div className={local.lead}>
              {/* The heading of the region below names it for a screen reader. */}
              <p className={local.title} aria-hidden="true">{text.heading}</p>
              {/* On a phone the bar has no room for it, so it stands here instead: once in the document either way. */}
              {phone && crumb !== undefined && <p className={local.who}>{crumb}</p>}
              <ProcessPerspective initial="teacher" captions={{ student: overviewHr.summaryCaptions.student, teacher: "" }}>{text.intro}</ProcessPerspective>
            </div>
            {digest !== undefined && <div className={local.figures}>{digest(read)}</div>}
            {header !== null && <div className={local.overview}>{header}</div>}
            {read.thresholds === undefined ? null : <FacultyRules comparison={read.thresholds} />}
            {below !== undefined && below(read)}
            <AboutRecord read={read}>
              <RecordLimits />
              <details className={local.all}>
                <summary><b>{text.allData}</b><span>{text.allDataNote}</span></summary>
                <div className={local.two}>
                  <WorkPanel id="sm-h" level={2} title={text.title}><Sections read={read} replayHref={replayHref} anchors={anchors} /></WorkPanel>
                  {after === null ? map ?? <ProvenanceMap documentId={documentId} /> : <div className={local.side}>{map ?? <ProvenanceMap documentId={documentId} />}{after}</div>}
                </div>
              </details>
            </AboutRecord>
          </div>
          </PlainPanels.Provider>
          {aside !== undefined && <aside className={local.aside}>{aside(read)}</aside>}
        </div>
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
