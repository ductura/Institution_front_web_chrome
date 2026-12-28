"use client";

// PD-1 on step 3 and 5 (WEB-2108, VIZ-S4): the process summary in the prototype's order, the eleven
// sections as `.sb-state` blocks, each marked observed or declared (Ductura_student.html, `summary()`).
import { Button, StepDetails, StepKv, StepLoading, StepSection, LinkArrow, TaskCard, TaskCardList, ToastRegion, Tag, useToasts } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  beforeText, declaredGapMinute, inOrder, observedGapMeta, stepsNotReceivedLine, stepsNotReceivedMeta,
} from "../../../../../../../src/components/summary/steps-not-received";
import { zagrebOffset } from "../../../../../../../src/lib/i18n/zagreb";
import { messagesHr } from "../../../../../../../src/lib/i18n/messages.hr";
import { createApi } from "../../../../../../../src/client/api.ts";

import type { EventDisputesPort } from "../../../../../../../src/client/event-disputes.ts";
import type { SubmissionNote } from "../../../../../../../src/client/submission.ts";
import type { NotesRead, SummaryRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import type { NoteAdded } from "../../../../../../../src/components/predaja/NoteDialog.tsx";

import { EventDisputeSlot, EventDisputesProvider } from "../../event-dispute/EventDisputes";
import { leafOf } from "../../home/taskCard";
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

const observed = <Tag>{t.observed}</Tag>;
const declared = <Tag tone="open">{t.declared}</Tag>;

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
            <li key={note.id}><span>{note.text}</span><small>{at(note.createdAt)}</small></li>
          ))}</ul>)}
        {!submitted && notes.kind === "ready" && noteOpen && (
          <NoteForm online={online} onAdd={onAddNote} onCancel={() => onNoteOpen(false)}
            onAdded={(note) => { onNoteAdded(note); onNoteOpen(false); show(t.notes.added); }} />
        )}
        <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.notes.toastLabel} closeLabel={t.notes.toastClose} />
    </StepSection>
  );
}

/**
 * Daniel 8. 12.: every dated event and note is a task card, as on the teacher's summary; the slot tells the
 * sections apart, the leaf carries the day. Versions, conversations and the origin map stay plain lines.
 */
const SLOT = { sessions: 0, pastes: 2, gaps: 4, notes: 5 } as const;

type EventProps = { section: SummaryEventSection; index: number; marked: boolean; slot: number; from: string; title: string; meta?: ReactNode; action?: ReactNode };

/** One event as a card and, when the panel reads marks, its supplements and disputes under it. */
function Event({ section, index, marked, from, ...card }: EventProps) {
  const id = summaryEventId(section, index);
  return <TaskCard as="li" marks={{ "data-event": id }} leaf={leafOf(from)} {...card}
    foot={marked ? <EventDisputeSlot eventId={id} role="student" /> : undefined} />;
}

/** WEB-PREDAJA-SAZETO: a section as one line with its state; the details are folded under it. */
function Part({ title, tag, state, open, children }: { title: string; tag?: ReactNode; state?: ReactNode; open?: boolean; children: ReactNode }) {
  return <Fold title={title} heading tag={tag} state={state} open={open}>{children}</Fold>;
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
  if (summary.kind !== "ready") {
    return (
      <FlowPart id="sb-sum-h" title={t.title} tag={kind} busy={summary.kind === "loading"}>
        {summary.kind === "loading" && <StepLoading message={t.loading} />}
        {summary.kind === "error" && <>
          <p className="note" role="alert">{t.error}</p>
          <p><Button tone="secondary" onClick={props.onRetry}>{t.retry}</Button></p>
        </>}
        {summary.kind === "unavailable" && <p className="note">{t.unavailable}</p>}
        {summary.kind !== "loading" && <Notes {...props} />}
      </FlowPart>
    );
  }
  return <ReadySummary {...props} summary={summary} />;
}

// Mount the extra reads only once the summary is ready. A retry unmounts them and cancels stale updates.
function ReadySummary(props: SummaryPanelProps & { summary: Extract<SummaryRead, { kind: "ready" }> }) {
  const { summary, submitted, confirmed, workHref, kind } = props;
  const notes = <Notes {...props} />;
  const raw = summary.summary;
  const reports = raw.stepsNotReceived?.items ?? [];
  const hasGaps = raw.recordState === "has_gaps";
  const s = panelSections(raw, { submitted });
  const { disputes } = props;
  const extras = useExtras(props.assignmentId, disputes?.documentId, props.declarationKey);
  const marked = disputes !== undefined;
  const body = (
    <>
      {s.intro && <p className="note">{s.intro}</p>}
      <div className={styles.made}>
      <Figures note={t.editing.note} items={[
        { label: t.editing.title, value: s.editing.value, meta: s.editing.label },
        { label: t.sessions.title, value: s.sessions.value },
        { label: t.versions.title, value: extraState(extras?.versions, (v) => `${v.lines.length}${v.more ? "+" : ""}`) ?? "–" },
      ]} />
      <Track input={{ sessions: raw.sessions.items, pastes: raw.pastes.listed, gaps: raw.gaps.items }}
        replayHref={props.replayHref} />
      </div>
      <div className={styles.parts}>
      <Part title={t.period.title} tag={observed}
        state={s.period.kind === "none" ? s.period.text : s.period.rows.length === 1 ? s.period.rows[0]?.value
          : t.period.range.replace("{from}", s.period.rows[0]?.value ?? "").replace("{to}", s.period.rows[1]?.value ?? "")}>
        {s.period.kind === "none" ? <p>{s.period.text}</p> : s.period.rows.map((row) => <StepKv key={row.label} label={row.label}>{row.value}</StepKv>)}
      </Part>
      <Part title={t.sessions.title} tag={observed} state={s.sessions.value}>
        <StepKv label={t.sessions.label}>{s.sessions.value}</StepKv>
        <p className="meta">{s.sessions.meta}</p>
        {s.sessions.list.length > 0 && <StepDetails summary={t.sessions.list}><TaskCardList label={t.sessions.list}>{s.sessions.list.map((line, i) => (
          <Event key={i} section="sessions" index={i} marked={marked} slot={SLOT.sessions} from={raw.sessions.items[i]?.from ?? ""} title={line} />
        ))}</TaskCardList></StepDetails>}
      </Part>
      <Part title={t.versions.title} tag={observed}>
        <Extra read={extras?.versions} fallback={t.versions.unavailable}>{(v) => v.lines.length === 0 ? <p>{t.versions.none}</p> : (
          <><ul className="facts">{v.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>{v.more && <p className="meta">{t.versions.more}</p>}</>
        )}</Extra>
      </Part>
      <Part title={t.pastes.title} tag={s.pastes.items.length > 0 ? observed : undefined}
        state={s.pastes.items.length === 0 ? t.pastes.none : t.pastes.count.replace("{n}", String(s.pastes.items.length))}>
        {s.pastes.items.length === 0 ? <p>{t.pastes.none}</p> : (
          <TaskCardList label={t.pastes.title}>{s.pastes.items.map((line, i) => (
            <Event key={i} section="pastes" index={i} marked={marked} slot={SLOT.pastes} from={raw.pastes.listed[i]?.at.from ?? ""}
              title={line} meta={t.pastes.origin} action={<a href={workHref}>{t.pastes.place}<LinkArrow /></a>} />
          ))}</TaskCardList>
        )}
        <p className="meta">{s.pastes.meta}</p>
      </Part>
      <Part title={t.assistant.title} state={extraState(extras?.assistant, (a) => a.enabled ? t.assistant.enabled : t.assistant.disabled)}>
        <Extra read={extras?.assistant} fallback={t.assistant.unavailable}>{(a) => (
          <>
            <p>{a.enabled ? t.assistant.enabled : t.assistant.disabled}</p>
            {a.enabled && (a.lines.length === 0 ? <p>{t.assistant.none}</p> : <ul className="facts">{a.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>)}
          </>
        )}</Extra>
        <p className="meta">{t.assistant.meta}</p>
      </Part>
      <Part title={t.gaps.title} tag={reports.length ? undefined : observed} open={hasGaps}
        state={reports.length ? undefined : !hasGaps ? t.gaps.none : t.gaps.count.replace("{n}", String(s.gaps.items.length))}>
        {!hasGaps ? <p>{t.gaps.none}</p> : (
          <TaskCardList label={t.gaps.title}>
            {raw.gaps.items.map((g, i) => (
              <Event key={i} section="gaps" index={i} marked={marked} slot={SLOT.gaps} from={declaredGapMinute(g)}
                title={inOrder(g.previousEndedAt, g.nextStartedAt) ? s.gaps.items[i]! : beforeText(at(g.nextStartedAt))}
                meta={observedGapMeta(t.gaps.why, reports.length > 0)} />
            ))}
            {reports.map((step, i) => (
              <TaskCard key={`report-${i}`} as="li" slot={SLOT.gaps} leaf={leafOf(declaredGapMinute(step))}
                title={stepsNotReceivedLine(step, at, zagrebOffset)} meta={stepsNotReceivedMeta()} />
            ))}
          </TaskCardList>
        )}
        {s.gaps.hint && <p className="meta">{s.gaps.hint}</p>}
      </Part>
      <Part title={t.declaration.title} state={confirmed || submitted ? t.declaration.confirmed : t.declaration.missing}>
        {confirmed || submitted ? <>
          <Extra read={extras?.declaration} fallback={t.declaration.detailsUnavailable}>{(blocks) => blocks === null
            ? <p className="note">{t.declaration.detailsUnavailable}</p>
            : <>
              <StepSection label={t.declaration.recordedTitle} heading>{blocks.recorded.map((line, i) => <p key={i}>{line}</p>)}</StepSection>
              <StepSection label={t.declaration.studentTitle} heading>{blocks.student.map((line, i) => <p key={i}>{line}</p>)}</StepSection>
            </>}</Extra>
        </> : undefined}
      </Part>
      {notes}
      <Part title={t.record.title} tag={<Tag>{messagesHr.summary.gaps.derived}</Tag>} state={s.record.state}>
        {s.record.unchanged ? <p className="meta">{s.record.unchanged}</p> : undefined}
      </Part>
      <Part title={t.provenance.title}>
        <Extra read={extras?.provenance} fallback={t.provenance.unavailable}>{(p) => (
          <>
            <StepSection label={t.provenance.sharesTitle} heading><ul className="facts">{p.shares.map((line, i) => <li key={i}>{line}</li>)}</ul></StepSection>
            <StepSection label={t.provenance.marksTitle} heading>
              {p.marks.length === 0 ? <p>{t.provenance.none}</p> : <ul className="facts">{p.marks.map((line, i) => <li key={i}>{line}</li>)}</ul>}
            </StepSection>
            <p className="meta">{t.provenance.notice}</p>
          </>
        )}</Extra>
        <p className="meta">{t.provenance.meta}</p>
        <a href={workHref}>{t.provenance.link}<LinkArrow /></a>
      </Part>
      </div>
    </>
  );
  return (
    <FlowPart id="sb-sum-h" title={t.title} tag={kind}>
      {disputes === undefined ? body
        : <EventDisputesProvider port={disputes.port} documentId={disputes.documentId}>{body}</EventDisputesProvider>}
    </FlowPart>
  );
}
