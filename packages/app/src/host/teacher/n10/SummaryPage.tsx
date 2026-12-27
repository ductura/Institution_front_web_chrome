"use client";

import { Button, Details, Highlight, Tag, TaskCard, TaskCardLink, TaskCardList } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { replayLink } from "../../shared/replay-entry/entry";
import { ProcessPerspective } from "../../../../../../src/components/summary/ProcessPerspective";
import { overviewHr } from "../../../../../../src/components/summary/ProcessSummaryView.messages.hr";
import { goToSignIn } from "../../../../../../src/client/api";
import { Kv, WorkPage, WorkPanel, workPageStyles as styles } from "../../shared/work-page/WorkPage";
import local from "./SummaryPage.module.css";
import { useTaskCrumb, type WorkContext } from "../n06/task-context";
import {
  assistantAnchor, assistantTransfers, at, atEdge, characters, charactersGenitive, duration, loadSummary, measuredLine, minutesGenitive, pasteAnchor,
  period, rulesLine, segmentLine, sessionLine, sessionsCount, sessionsGenitive, versionLines, type N10Note, type N10Port, type N10Read, type FacultyComparison,
  type ThresholdState,
} from "./model";
import { leafOf } from "../../student/home/taskCard";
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

/** Daniel 8. 12.: every listed fact is a task card; the slot tells the sections apart, the leaf carries the day. */
const SLOT = { sessions: 0, versions: 1, pastes: 2, assistant: 3, gaps: 4, notes: 5 } as const;

/** A recorded segment (paste or transfer): its line, the note under it, and the jump link; the section heading carries the tag. */
function Entry({ slot, from, line, note, jump }: { slot: number; from: string; line: string; note: string; jump: ReactNode }) {
  return <TaskCard as="li" slot={slot} leaf={leafOf(from)} title={line} meta={note} action={jump} />;
}

function NotesSection({ notes }: { notes: readonly N10Note[] | undefined }) {
  return (
    <Section title={text.notesTitle} basis={notes?.length ? "declared" : null}>
      {notes === undefined ? <Unavailable /> : notes.length === 0 ? <p>{text.notesEmpty}</p> : (
        <>
          <TaskCardList label={text.notesTitle}>{notes.map((note) => (
            <TaskCard key={note.id} as="li" slot={SLOT.notes} leaf={leafOf(note.createdAt)} title={note.text} meta={at(note.createdAt)} />
          ))}</TaskCardList>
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
      {rows.length > 0 && <TaskCardList label={text.rulesTitle}>{rows.map((row) => (
        <TaskCard key={row.origin} as="li" marks={{ "data-origin": row.origin }} title={KIND_LABEL[row.origin]}
          meta={atEdge(row) ? `${measuredLine(row)}. ${text.rulesAtEdge}` : measuredLine(row) ?? undefined} action={<Tag>{STATE_LABEL[row.state]}</Tag>} />
      ))}</TaskCardList>}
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
      <ProcessPerspective initial="teacher" captions={overviewHr.summaryCaptions}>{text.intro}</ProcessPerspective>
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
          <TaskCardList label={text.sessionsList}>{sessions.items.map((s, i) => (
            <TaskCard key={i} as="li" slot={SLOT.sessions} leaf={leafOf(s.from)} title={sessionLine(s)}
              action={replayHref && <TaskCardLink tone="secondary" aria-label={text.replayLabel(sessionLine(s))}
                href={replayLink(replayHref, "summary", { kind: "session", at: s.from })}>{text.replay}</TaskCardLink>} />
          ))}</TaskCardList>
        </Details>
      </Section>
      <Section title={text.activeTitle} basis={details && "derived"}>
        {details === null ? <Unavailable /> : <Kv label={text.activeLabel(sessionsGenitive(sessions.count))}>{duration(details.activeEditingMinutes)}</Kv>}
        <p className="note">{text.activeNote}</p>
      </Section>
      <Section title={text.versionsTitle}>
        {versionList === null ? <Unavailable /> : versionList.length === 0 ? <p className="meta">{text.versionsEmpty}</p>
          : <TaskCardList label={text.versionsTitle}>{versionList.map((v) => <TaskCard key={v.revision} as="li" slot={SLOT.versions} title={v.line} />)}</TaskCardList>}
      </Section>
      <Section title={text.pastesTitle} basis={pastes.listed.length > 0 ? "observed" : null}>
        {pastes.listed.length === 0 ? <p className="meta">{text.pastesEmpty}</p> : (
          <TaskCardList label={text.pastesTitle}>{pastes.listed.map((p, i) => (
            <Entry key={i} slot={SLOT.pastes} from={p.at.from} line={`${segmentLine(p.at)}, ${characters(p.characters)}`}
              note={text.sourceNotObserved} jump={<Jump id={pasteAnchor(i)} anchors={anchors} />} />
          ))}</TaskCardList>
        )}
        <p className="meta">{text.pastesMeta(charactersGenitive(pastes.listedAboveCharacters))}</p>
      </Section>
      <Section title={text.assistantTitle} basis={(transfers?.length ?? 0) > 0 ? "observed" : null}>
        {transfers === null ? <Unavailable /> : transfers.length === 0 ? <p className="meta">{text.assistantEmpty}</p> : (
          <TaskCardList label={text.assistantTitle}>{transfers.map((t, i) => (
            <Entry key={i} slot={SLOT.assistant} from={t.from} line={segmentLine(t)}
              note={text.assistantDetailsMissing} jump={<Jump id={assistantAnchor(i)} anchors={anchors} />} />
          ))}</TaskCardList>
        )}
        <p className="meta">{text.assistantNote}</p>
      </Section>
      <Section title={text.gapsTitle}>
        {hasGaps ? (
          <TaskCardList label={text.gapsTitle}>{gaps.items.map((g, i) => (
            <TaskCard key={i} as="li" slot={SLOT.gaps} leaf={leafOf(g.previousEndedAt)} title={text.gap(at(g.previousEndedAt), at(g.nextStartedAt))} meta={text.gapWhy} />
          ))}</TaskCardList>
        )
          : <p>{text.gapsNone}</p>}
      </Section>
      <NotesSection notes={read.notes} />
      {read.thresholds === undefined ? null : <FacultyRules comparison={read.thresholds} />}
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

/**
 * N-10 "Sažetak procesa" as its own page (WEB-2157). Daniel 24. 12. 2026.: the figures and how the work came about across the
 * page; behind "Svi podaci" the summary on the left and, on the right, the origin map
 * (`map`, N-10 br. 18; not part of this task). "Prikaži mjesto u radu" is offered only for an anchor the map
 * reports in `anchors`. There is no role prop: the summary is the one the student sees (PRODUCT §5 rule 5).
 */
export default function SummaryPage({ port, documentId, workHref, signInHref, replayHref = null, map, anchors = new Set(), task, header = null, after = null, digest, below }: {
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
}) {
  // F4-NAS-R12: the student, the kind of work and the assignment's title above the summary.
  const crumb = useTaskCrumb(documentId, task);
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
  let full = false;
  if (read === null || read.kind === "signedOut") {
    body = <WorkPanel id="pg-h" title={text.title} busy><p className="note" role="status">{text.loading}</p><div className="skel w80" /><div className="skel w60" /><div className="skel w40" /></WorkPanel>;
  } else if (read.kind === "unavailable") {
    body = (
      <WorkPanel id="pg-h" title={text.title}>
        <p className="note" role="alert">{text.error}</p>
        <div className={styles.acts}><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></div>
      </WorkPanel>
    );
  } else if (read.kind === "notFound") body = <WorkPanel id="pg-h" title={text.title}><p className="note" role="alert">{text.notFound}</p></WorkPanel>;
  else if (read.kind === "empty") {
    body = (
      <WorkPanel id="pg-h" title={text.title}>
        <div data-record-state="insufficient">
          <p role="status"><strong>{text.empty}</strong></p>
          <p className="note">{text.emptyReason}</p>
        </div>
        {read.notes === undefined || read.notes.length === 0 ? null : <NotesSection notes={read.notes} />}
      </WorkPanel>
    );
  }
  else {
    full = true;
    body = (
      <>
        <h1 className="visually-hidden">{text.title}</h1>
        {digest !== undefined && <div>{digest(read)}</div>}
        {header !== null && <div>{header}</div>}
        {below !== undefined && below(read)}
        <details className={local.all}>
          <summary><b>{text.allData}</b><span>{text.allDataNote}</span></summary>
          <div className={local.two}>
            <WorkPanel id="sm-h" level={2} title={text.title}><Sections read={read} replayHref={replayHref} anchors={anchors} /></WorkPanel>
            {after === null ? map ?? <ProvenanceMap documentId={documentId} /> : <div className={local.side}>{map ?? <ProvenanceMap documentId={documentId} />}{after}</div>}
          </div>
        </details>
      </>
    );
  }
  return <WorkPage back={workHref} backLabel={text.backToWork} crumb={crumb} full={full}>
    {body}
    {read !== null && read.kind !== "signedOut" && read.kind !== "notFound" && <RecordLimits />}
  </WorkPage>;
}
