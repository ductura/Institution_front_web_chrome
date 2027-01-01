"use client";

// PD-1 on step 3 and 5 (WEB-2108, VIZ-S4): the process summary's eleven
// sections as `.sb-state` blocks, each marked observed or declared (Ductura_student.html, `summary()`).
import { StepDetails, StepKv, StepLoading, StepSection, LinkArrow, ToastRegion, useToasts } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { summaryMeasures as measure } from "../../../shared/work-review/summary-measures.hr";
import { RecordLimits } from "../../../shared/record-limits/RecordLimits";
import { observedGapMeta, stepsNotReceivedMeta, stepsNotReceivedOf } from "../../../../../../../src/components/summary/steps-not-received.ts";
import { LoadAlert } from "../../../states/States";
import { createApi } from "../../../../../../../src/client/api.ts";

import type { EventDisputesPort } from "../../../../../../../src/client/event-disputes.ts";
import type { SubmissionNote } from "../../../../../../../src/client/submission.ts";
import type { NotesRead, SummaryRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import type { NoteAdded } from "../../../../../../../src/components/predaja/NoteDialog.tsx";

import { factKey, factLabel, type SummaryFact } from "../../../shared/work-review/summary-fact";
import { EventDisputeSlot, EventDisputesProvider } from "../../event-dispute/EventDisputes";
import { FlowPart } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import { summaryText as t } from "./messages.hr";
import { summaryEventId, type SummaryEventSection } from "./model";
import { LOADING_EXTRAS, readDeclarationBlocks, readExtras, type Read, type SummaryExtras } from "./extras";
import Fold from "./Fold";
import styles from "./SummaryPanel.module.css";
import NoteForm from "./NoteForm";
import Track from "./Track";
import { at, panelSections } from "./panel-model";

export type SummaryPanelProps = {
  readonly summary: SummaryRead;
  readonly notes: NotesRead;
  readonly submitted: boolean;
  readonly confirmed: boolean;
  readonly online: boolean;
  /** The work's page: the prototype's "Prikaži mjesto u radu" and "Prikaži oznake u tekstu" go there. */
  readonly workHref: string;
  /** The kind of work, the tag beside the title. */
  readonly kind?: string;
  /** Whether the PD-4 form is open; opened by "Dodaj napomenu (nije obavezna)" on the checks too. */
  readonly noteOpen?: boolean;
  readonly onNoteOpen?: (open: boolean) => void;
  readonly onRetry: () => void;
  readonly onAddNote: (text: string) => Promise<NoteAdded>;
  readonly onNoteAdded: (note: SubmissionNote) => void;
  /**
   * The supplements and disputes of the summary's events (WEB-1305, R-08): read once for the work's
   * document and shown under each session, paste and gap. Without it the events stand alone.
   */
  readonly assignmentId?: string;
  /** Changes when the declaration was read again (the dialog closed); the declaration's blocks are then read again too. */
  readonly declarationKey?: unknown;
  readonly confirmedWork?: { readonly documentId: string; readonly revision: number } | null;
  readonly disputes?: { readonly port: EventDisputesPort; readonly documentId: string };
  /** The replay of the work; the track under the figures links there (WEB-PREDAJA-SAZETO). */
  readonly replayHref?: string;
};

/** The sections the summary route does not carry, read once per assignment and work (F4-PRE-R04). */
function useExtras(assignmentId: string | undefined, documentId: string | undefined, declarationKey: unknown): SummaryExtras | undefined {
  const [extras, setExtras] = useState<SummaryExtras>(LOADING_EXTRAS);
  useEffect(() => {
    if (assignmentId === undefined || documentId === undefined) return undefined;
    let live = true;
    setExtras(LOADING_EXTRAS);
    readExtras(assignmentId, documentId, createApi(), (part) => { if (live) setExtras((now) => ({ ...now, ...part })); });
    return () => { live = false; };
  }, [assignmentId, documentId]);
  // The declaration changes inside the dialog while the ids stay: its blocks are read again, the rest is not.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    if (assignmentId === undefined) return undefined;
    let live = true;
    void readDeclarationBlocks(assignmentId, createApi()).then((declaration) => { if (live) setExtras((now) => ({ ...now, declaration })); });
    return () => { live = false; };
  }, [declarationKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return assignmentId === undefined || documentId === undefined ? undefined : extras;
}

/** Loading and failure of one extra read are said as such, never as "nothing there". */
function Extra<T>({ read, fallback, children }: { read: Read<T> | undefined; fallback: string; children: (value: T) => ReactNode }) {
  if (read === undefined || read.kind === "unavailable") return <p className="note">{fallback}</p>;
  if (read.kind === "loading") return <p className="note" role="status">{t.loading}</p>;
  return <>{children(read.value)}</>;
}

/* Observed, derived or declared, in plain words. */
const observed = <span className={styles.kind}>{t.observed}</span>;
const declared = <span className={styles.kind}>{t.declared}</span>;
const derived = <span className={styles.kind}>{t.derived}</span>;

/** Section 9: the notes and, before the submission, the PD-4 form (R-36, R-37). */
function Notes({ notes, submitted, online, onAddNote, onNoteAdded, noteOpen = false, onNoteOpen = () => undefined }:
  Pick<SummaryPanelProps, "notes" | "submitted" | "online" | "onAddNote" | "onNoteAdded" | "noteOpen" | "onNoteOpen">) {
  const { toasts, show, dismiss } = useToasts();
  return (
    <StepSection id="sb-notes" label={t.notes.title} heading tag={notes.kind === "ready" && notes.notes.length > 0 ? declared : undefined}>
        {notes.kind === "loading" && <p className="note" role="status">{t.loading}</p>}
        {notes.kind === "unavailable" && <p className="note" role="alert">{t.notes.unavailable}</p>}
        {notes.kind === "ready" && (notes.notes.length === 0 ? <p className="meta">{t.notes.none}</p>
          : <ul className={flow.lines} aria-label={t.notes.title}>{notes.notes.map((note) => (
            <li key={note.id}><span>{note.text}</span><small>{at(note.createdAt)}{note.selfReport && `, ${t.notes.selfReport(note.selfReport.revision)}`}</small></li>
          ))}</ul>)}
        {!submitted && notes.kind === "ready" && noteOpen && (
          <NoteForm online={online} onAdd={onAddNote} onCancel={() => onNoteOpen(false)}
            onAdded={(note) => { onNoteAdded(note); onNoteOpen(false); show(t.notes.added); }} />
        )}
        <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.notes.toastLabel} closeLabel={t.notes.toastClose} />
    </StepSection>
  );
}

type EventProps = { section: SummaryEventSection; index: number; marked: boolean; title: string; meta?: ReactNode; action?: ReactNode };

/** One event as a row and, when the panel reads marks, its supplements and disputes under it. */
function Event({ section, index, marked, title, meta, action }: EventProps) {
  const id = summaryEventId(section, index);
  return (
    <li data-event={id}>
      <div className={styles.event}><span>{title}</span>{meta !== undefined && <small>{meta}</small>}</div>
      {action}
      {marked && <EventDisputeSlot eventId={id} role="student" />}
    </li>
  );
}

/** WEB-PREDAJA-SAZETO: a section as one line with its state; the details are folded under it. */
function Part({ title, tag, state, open, explanation, children }: { title: string; explanation?: string; tag?: ReactNode; state?: ReactNode; open?: boolean; children: ReactNode }) {
  return <Fold title={title} explanation={explanation} heading tag={tag} state={state} open={open}>{children}</Fold>;
}

/** The state of an extra read on the folded line: said only once it is read. */
function extraState<T>(read: Read<T> | undefined, of: (value: T) => string): string | undefined {
  return read?.kind === "ready" ? of(read.value) : undefined;
}

/** The three figures on top: editing time, sessions and versions; the note on editing time stays with them. */
function Figures({ items, note }: { items: readonly { label: string; value: string; meta?: string }[]; note: string }) {
  return (
    <div className={styles.figures}>
      <dl className={styles.numbers}>
        {items.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
            {item.meta && <dd className="meta">{item.meta}</dd>}
          </div>
        ))}
      </dl>
      <p className="note">{note}</p>
    </div>
  );
}

/**
 * PD-1, the process summary (WEB-2108): eleven sections, each marked observed or declared. The same
 * text for the student and the teacher (PRODUCT §5 rule 5); nothing here holds the submission (rule 11).
 */
export default function SummaryPanel(props: SummaryPanelProps) {
  const { summary, kind } = props;
  const retry = () => {
    // The retry button disappears during loading. Only the receipt made its title a focus target.
    if (props.submitted) document.getElementById("sb-sum-h")?.focus();
    props.onRetry();
  };
  // ReceiptScreen may already have focused the title while the summary was loading.
  return (
    <FlowPart id="sb-sum-h" title={t.title} tag={kind} busy={summary.kind === "loading"}>
      {summary.kind === "ready" && <ReadySummary {...props} summary={summary} />}
      {summary.kind === "loading" && <StepLoading message={t.loading} />}
      {summary.kind === "error" && <LoadAlert body={t.error} retry={{ label: t.retry, onRetry: retry }} />}
      {summary.kind === "unavailable" && <p className="note">{t.unavailable}</p>}
      {(summary.kind === "error" || summary.kind === "unavailable") && <Notes {...props} />}
      {summary.kind !== "loading" && <div className={styles.limits}><RecordLimits /></div>}
    </FlowPart>
  );
}

// Mount the extra reads only once the summary is ready. A retry unmounts them and cancels stale updates.
function ReadySummary(props: SummaryPanelProps & { summary: Extract<SummaryRead, { kind: "ready" }> }) {
  const { summary, submitted, confirmed, workHref } = props;
  const notes = <Notes {...props} />;
  const raw = summary.summary;
  const s = panelSections(raw, { submitted });
  const { disputes } = props;
  const extras = useExtras(props.assignmentId, disputes?.documentId, props.declarationKey);
  const marked = disputes !== undefined;
  const { confirmedWork } = props;
  const fact = (name: SummaryFact) => {
    if (!confirmedWork || confirmedWork.documentId !== disputes?.documentId) return null;
    const eventId = factKey(name, confirmedWork.revision);
    if (!eventId) return null;
    const label = factLabel(name, confirmedWork.revision);
    return (
      <div key={eventId} role="group" aria-label={label} data-fact={eventId}>
        <p className="meta">{label}</p>
        <EventDisputeSlot eventId={eventId} role="student" />
      </div>
    );
  };
  const trackGaps = [...raw.gaps.items, ...stepsNotReceivedOf(raw).map((step) => ({ ...step, evidenceKind: "declared" as const }))];
  const gapRows = trackGaps.length;
  const body = (
    <div className={styles.root}>
      <div className={styles.main}>
      {s.intro && <p className="note">{s.intro}</p>}
      <div className={styles.made}>
      <Figures note={t.editing.note} items={[
        { label: t.editing.title, value: s.editing.value, meta: s.editing.label },
        { label: t.sessions.title, value: s.sessions.value, meta: measure.sessions },
        { label: t.versions.title, value: extraState(extras?.versions, (v) => `${v.lines.length}${v.more ? "+" : ""}`) ?? "–",
          meta: extraState(extras?.versions, (v) => v.more ? measure.versions + " " + measure.partial : measure.versions) },
      ]} />
      {fact("editing")}
      <Track input={{ sessions: raw.sessions.items, pastes: raw.pastes.listed, gaps: trackGaps }}
        replayHref={props.replayHref} />
      </div>
      <div className={styles.parts}>
      <Part title={t.period.title} explanation={s.period.kind === "rows" ? measure.period : undefined} tag={observed}
        state={s.period.kind === "none" ? s.period.text : s.period.rows.length === 1 ? s.period.rows[0]?.value
          : t.period.range.replace("{from}", s.period.rows[0]?.value ?? "").replace("{to}", s.period.rows[1]?.value ?? "")}>
        {s.period.kind === "none" ? <p>{s.period.text}</p> : s.period.rows.map((row) => <StepKv key={row.label} label={row.label}>{row.value}</StepKv>)}
        {s.period.kind === "none" ? fact("period") : <>{fact("first")}{fact("last")}</>}
      </Part>
      <Part title={t.sessions.title} tag={observed} state={s.sessions.value}>
        <StepKv label={t.sessions.label}>{s.sessions.value}</StepKv>
        {fact("sessions")}
        <p className="meta">{s.sessions.meta}</p>
        {fact("break")}
        {s.sessions.list.length > 0 && <StepDetails summary={t.sessions.list}><ul className={styles.events} role="list" aria-label={t.sessions.list}>{s.sessions.list.map((line, i) => (
          <Event key={i} section="sessions" index={i} marked={marked} title={line} />
        ))}</ul></StepDetails>}
      </Part>
      <Part title={t.versions.title} tag={observed}>
        <Extra read={extras?.versions} fallback={t.versions.unavailable}>{(v) => v.lines.length === 0 ? <p>{t.versions.none}</p> : (
          <><ul className="facts">{v.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>{v.more ? <p className="meta">{t.versions.more}</p> : v.latest === confirmedWork?.revision && fact("versions")}</>
        )}</Extra>
      </Part>
      <Part title={t.assistant.title} state={extraState(extras?.assistant, (a) => a.enabled ? t.assistant.enabled : t.assistant.disabled)}>
        <Extra read={extras?.assistant} fallback={t.assistant.unavailable}>{(a) => (
          <>
            <p>{a.enabled ? t.assistant.enabled : t.assistant.disabled}</p>
            {fact("assistant")}
            {a.enabled && a.lines.length > 0 && <p className="meta">{measure.requests}</p>}
            {a.enabled && (a.lines.length === 0 ? <p>{t.assistant.none}</p> : <ul className="facts">{a.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>)}
          </>
        )}</Extra>
        <p className="meta">{t.assistant.meta}</p>
      </Part>
      <Part title={t.declaration.title} state={confirmed || submitted ? t.declaration.confirmed : t.declaration.missing}>
        {confirmed || submitted ? <>
          <Extra read={extras?.declaration} fallback={t.declaration.detailsUnavailable}>{(blocks) => blocks === null
            ? <p className="note">{t.declaration.detailsUnavailable}</p>
            : <>
              {blocks.reference && blocks.reference.documentId === confirmedWork?.documentId
                && blocks.reference.revision === confirmedWork.revision && blocks.reference.submitted === submitted && fact("declaration")}
              <StepSection label={t.declaration.recordedTitle} heading>{blocks.recorded.map((line, i) => <p key={i}>{line}</p>)}</StepSection>
              <StepSection label={t.declaration.studentTitle} heading>{blocks.student.map((line, i) => <p key={i}>{line}</p>)}</StepSection>
            </>}</Extra>
        </> : undefined}
      </Part>
      <Part title={t.record.title} tag={derived} state={s.record.state}>
        {fact("record")}
        {s.record.unchanged ? <p className="meta">{s.record.unchanged}</p> : undefined}
      </Part>
      <Part title={t.provenance.title}>
        <Extra read={extras?.provenance} fallback={t.provenance.unavailable}>{(p) => (
          <>
            <StepSection label={t.provenance.sharesTitle} heading tag={derived}><ul className="facts">{p.shares.map((line, i) => <li key={i}>{line}</li>)}</ul></StepSection>
            {p.revision === confirmedWork?.revision && fact("shares")}
            <StepSection label={t.provenance.marksTitle} heading>
              {p.marks.length === 0 ? <p>{t.provenance.none}</p> : <ul className="facts">{p.marks.map((line, i) => <li key={i}>{line}</li>)}</ul>}
            </StepSection>
            {p.revision === confirmedWork?.revision && fact("marks")}
            <p className="meta">{t.provenance.notice}</p>
          </>
        )}</Extra>
        <p className="meta">{t.provenance.meta}</p>
        <a href={workHref}>{t.provenance.link}<LinkArrow /></a>
      </Part>
      </div>
      </div>
      <div className={styles.aside}>
      <Part title={t.pastes.title} explanation={measure.pastes} tag={s.pastes.items.length > 0 ? observed : undefined}
        state={s.pastes.items.length === 0 ? t.pastes.none : t.pastes.count.replace("{n}", String(s.pastes.items.length))}>
        {s.pastes.items.length === 0 ? <p>{t.pastes.none}</p> : (
          <ul className={styles.events} role="list" aria-label={t.pastes.title}>{s.pastes.items.map((line, i) => (
            <Event key={i} section="pastes" index={i} marked={marked} title={line} meta={t.pastes.origin} action={<a href={workHref}>{t.pastes.place}<LinkArrow /></a>} />
          ))}</ul>
        )}
        {fact("pastes")}
        <p className="meta">{s.pastes.meta}</p>
        {fact("threshold")}
      </Part>
      <Part title={t.gaps.title} explanation={measure.gaps} tag={s.gaps.declared.length === 0 ? observed : s.gaps.items.length === 0 ? declared : undefined} open={gapRows > 0}
        state={gapRows === 0 ? t.gaps.none : t.gaps.count.replace("{n}", String(gapRows))}>
        {gapRows === 0 ? <p>{t.gaps.none}</p> : <ul className={styles.events} role="list" aria-label={t.gaps.title}>{s.gaps.items.map((line, i) => (
          <Event key={i} section="gaps" index={i} marked={marked} title={line} meta={observedGapMeta(t.gaps.why, s.gaps.declared.length > 0)} />
        ))}{s.gaps.declared.map((line, i) => (
          <Event key={`declared-${i}`} section="gaps" index={s.gaps.items.length + i} marked={false}
            title={line} meta={stepsNotReceivedMeta(stepsNotReceivedOf(raw)[i]?.interruption)} />
        ))}</ul>}
        {fact("gaps")}
        {s.gaps.hint && <p className="meta">{s.gaps.hint}</p>}
      </Part>
      {notes}
      </div>
    </div>
  );
  return disputes === undefined ? body
    : <EventDisputesProvider key={disputes.documentId} port={disputes.port} documentId={disputes.documentId}>{body}</EventDisputesProvider>;
}
