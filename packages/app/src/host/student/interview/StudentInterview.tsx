"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@ductura/ui";

import { momentLink } from "../../shared/replay-entry/moment-link";
import { interviewMessages as text } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { afterAttach, afterSend, attachNote, canAttach, explanationError, orderedQuestions, paragraphLabel, sendExplanation, shownDate, wordDate } from "./model";
import type { InterviewPort, InterviewQuestion, InterviewRead } from "./port";
import Agreements from "./Agreements";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import styles from "./Interview.module.css";
import MomentQuestions, { type MomentPort } from "../../shared/moment-questions/MomentQuestions";
import { momentQuestionsHr } from "../../shared/moment-questions/messages.hr";

type Ready = Extract<InterviewRead, { kind: "ready" }>;

/**
 * Student's page for a teacher's invitation to a talk about the work (WEB-1531, PIL-K-RAZGOVOR). The
 * student sees the questions the server reveals to them and may write explanations; notes only while the
 * port has a route for them. The fixed notice says the talk is not an accusation; the page never shows an
 * outcome, grade or suspicion. Before the invitation the server answers 403, shown as "not yet scheduled".
 */
export default function StudentInterview({ port, documentId, assignmentId, onChooseSlot, onSignedOut, onNotFound, initial = null, moments, replayHref = null }: {
  port: InterviewPort; documentId: string;
  moments?: MomentPort;
  /** The student's own replay of the work; the questions from the record lead to it. */
  replayHref?: string | null;
  /** The assignment whose plan takes what was agreed; without it the agreements are not shown. */
  assignmentId?: string; onChooseSlot?: () => void; onSignedOut?: () => void; onNotFound?: () => void;
  /** A read already in hand (the tests); the page then reads again only on retry. */
  initial?: InterviewRead | null;
}) {
  const region = useRegion("hr");
  const [read, setRead] = useState<InterviewRead | null>(initial);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const closed = useRef<string | null>(null);
  const fileId = useId();
  const access = useRef(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // A closed box keeps its draft; the label of its field names the question.
  useUnsentSource((text) => (Object.values(drafts).includes(text) ? { fill: true } : null));
  const [pending, setPending] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [attaching, setAttaching] = useState(false);
  const [notice, setNotice] = useState<{ tone: "status" | "alert"; message: string } | null>(null);

  useEffect(() => {
    if (attempt === 0 && initial !== null) return;
    let active = true;
    void port.read(documentId).then((next) => { if (active) setRead(next); }).catch(() => { if (active) setRead({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [port, documentId, attempt, initial]);

  useEffect(() => {
    if (read?.kind === "signedOut") onSignedOut?.();
    if (read?.kind === "notFound") onNotFound?.();
  }, [read, onSignedOut, onNotFound]);

  if (read === null || read.kind === "signedOut" || read.kind === "notFound") return <div className={look.state}><ListSkeleton label={text.loading} /></div>;
  // R-14, R-15: the student practises on the moments of their own work, also before the invitation.
  const practice = moments && (
    <MomentQuestions port={moments} documentId={documentId} replayHref={replayHref} note={`${momentQuestionsHr.intro} ${momentQuestionsHr.practice}`} />
  );
  if (read.kind === "notInvited") return <><p role="status" className={look.state}>{text.notInvited}</p><div className={look.state}>{practice}</div></>;
  if (read.kind !== "ready") {
    const again = () => { setRead(null); setAttempt((n) => n + 1); };
    return <div className={look.state}><LoadAlert body={<>{text.unavailable} <button type="button" className={styles.act} onClick={again}>{text.retry}</button></>} /></div>;
  }

  const shown: Ready = read;
  // Suspend the old questions before a renewed read. A concurrent attachment or
  // explanation from before the refusal must not restore them. Keep the draft.
  const refused = (kind: string) => {
    if (kind !== "notInvited" && kind !== "signedOut" && kind !== "notFound") return false;
    access.current += 1;
    setRead(null);
    if (kind === "notInvited") setAttempt((n) => n + 1);
    else if (kind === "signedOut") onSignedOut?.();
    else onNotFound?.();
    return true;
  };
  const send = async (key: string, questionId: string | null) => {
    setPending(key);
    setNotice(null);
    const before = access.current;
    const result = await sendExplanation(port, documentId, questionId, drafts[key] ?? "");
    setPending(null);
    if (before !== access.current || refused(result.kind)) return;
    const next = afterSend(shown, result);
    setRead(next.read);
    setNotice({ tone: next.sent ? "status" : "alert", message: next.message });
    if (next.sent) setDrafts((d) => ({ ...d, [key]: "" }));
  };

  const attach = async (file: File | undefined) => {
    if (!file || attaching) return;
    setNotice(null);
    setAttaching(true);
    const before = access.current;
    const result = await attachNote(port, documentId, file);
    setAttaching(false);
    if (before !== access.current || refused(result.kind)) return;
    if (result.kind === "invalid") { setFileError(result.message); return; }
    setFileError(undefined);
    const next = afterAttach(shown, result);
    setRead(next.read);
    setNotice({ tone: next.saved ? "status" : "alert", message: next.message });
    // A held interview (409) ends the action: read the server's held state again.
    if (result.kind === "held") setAttempt((n) => n + 1);
  };

  // The field opens on touch, one at a time, so the screen has at most one filled action; a draft stays when closed.
  const sent = (questionId: string | null) => read.explanations.filter((e) => e.questionId === questionId);
  const box = (key: string, questionId: string | null, label: string, title: string, reference?: string, excerpt?: string, criterionLabel?: string, closing?: InterviewQuestion["closing"], moment?: string | null) => {
    const about = reference ? `${reference}, ${title}` : undefined;
    const value = drafts[key] ?? "";
    const error = value.trim() === "" ? null : explanationError(value);
    const expanded = open === key;
    const answered = sent(questionId);
    return (
      <>
        <div className={styles.row}>
          <div>
            {reference && <p className={styles.sub}>{reference}</p>}
            <p className={styles.question}>{title}</p>
            {criterionLabel && <p className={styles.sub}>{criterionLabel}</p>}
            {moment && <a className={styles.sub} href={moment}>{text.atMoment}</a>}
            {closing && (
              <>
                <p className={styles.sub}>{text.closed.replace("{date}", () => shownDate(closing.closedAt, region))} {closing.systemError ? text.closedSystemError : text.closedNoSystemError}</p>
                <p className={`${styles.sub} ${styles.reason}`}>{text.closedReason.replace("{reason}", () => closing.reason)}</p>
              </>
            )}
            {answered.map((e) => <p key={e.id} className={expanded ? styles.given : `${styles.given} ${styles.short}`}>{e.text}</p>)}
          </div>
          {answered.length > 0 && <span className={styles.done}>{text.answered}</span>}
          {/* The open field replaces the action; Escape closes it and the action returns, focused. */}
          {!expanded && (
            <button type="button" className={styles.act} data-opens aria-expanded={false} ref={(node) => { if (node && closed.current === key) { closed.current = null; node.focus(); } }}
              onClick={() => setOpen(key)}>
              {answered.length > 0 ? text.more : text.explain}{about ? <span className={look.sr}>: {about}</span> : null}
            </button>
          )}
        </div>
        {expanded && (
          <div className={styles.answer} onKeyDown={(event) => { if (event.key === "Escape") { closed.current = key; setOpen(null); } }}>
            {excerpt && <blockquote className={`${sheet.sheet} ${styles.excerpt}`}><p>{excerpt}</p></blockquote>}
            <Answer label={label} about={about} value={value} error={error} busy={pending === key} onChange={(next) => setDrafts((d) => ({ ...d, [key]: next }))} />
            <Button tone="primary" busy={pending !== null} disabled={explanationError(value) !== null} onClick={() => void send(key, questionId)}>
              {pending === key ? text.sending : text.send}
            </Button>
          </div>
        )}
      </>
    );
  };

  const agreed = assignmentId !== undefined && port.agreements !== undefined && (
    <Agreements read={port.agreements} documentId={documentId} assignmentId={assignmentId} held={read.heldAt !== null} onSignedOut={onSignedOut} />
  );
  const slot = read.slot;
  const notes = port.attachNote !== undefined && canAttach(read);
  const answeredCount = read.questions.filter((q) => sent(q.id).length > 0).length;
  const main = (
    <div key="main" className={styles.main}>
      <section>
        <h2 className={styles.head}>
          {read.questions.length === 0 ? text.questionsTitle
            : text.questionsCount.replace("{done}", String(answeredCount)).replace("{all}", String(read.questions.length))}
        </h2>
        {read.questions.length === 0 ? <p className={styles.empty}>{text.noQuestions}</p> : (
          <ol className={styles.questions}>
            {orderedQuestions(read.questions).map((q) => (
              <li key={q.id}>
                {box(`q-${q.id}`, q.id, text.explanationLabel, q.text, paragraphLabel(q.paragraphRef), q.paragraphExcerpt, q.criterionLabel, q.closing, momentLink(q.atRevision, replayHref))}
              </li>
            ))}
          </ol>
        )}
        <div className={styles.general}>{box("general", null, text.explanationGeneral, text.generalTitle)}</div>
      </section>
      {practice}
    </div>
  );
  const side = (
    <aside key="side" className={styles.side}>
      {agreed}
      {(read.attachments.length > 0 || notes) && (
        <section>
          <h2 className={styles.head}>{text.forTalk}</h2>
          {notes && (
            <div className={styles.item}>
              <div>
                <p>{text.notesTitle}</p>
                <p id={`${fileId}-hint`} className={styles.sub}>{text.attachNoteHint}</p>
              </div>
              <span className={styles.attach}>
                <input id={fileId} className={look.sr} type="file" accept=".pdf,.txt" disabled={attaching} aria-invalid={fileError ? true : undefined}
                  aria-describedby={`${fileId}-hint`} onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ""; }} />
                <label htmlFor={fileId} className={styles.act} data-opens>{text.attachNote}</label>
              </span>
            </div>
          )}
          {attaching && <p role="status">{text.attaching}</p>}
          {fileError && <p role="alert" className={sheet.error}>{fileError}</p>}
          {read.attachments.map((name) => <p key={name} className={styles.sub}>{text.attached}: {name}</p>)}
        </section>
      )}
      <p className={styles.sub}><strong>{read.workTitle ? `${text.title}, ${read.workTitle}` : text.title}.</strong> {text.notice}</p>
    </aside>
  );
  return (
    <div className={styles.page}>
      {/* The agreed time comes first. */}
      <section className={styles.slot}>
        <h2 className={look.sr}>{text.slotTitle}</h2>
        {slot && <span className={styles.number} aria-hidden="true">{dayOfMonth(slot.at, region.region.timeZone)}</span>}
        <div>
          <p className={styles.when}>{slot ? wordDate(slot.at, region) : text.slotNone}</p>
          {slot?.place && <p className={styles.sub}>{slot.place}</p>}
          {read.heldAt && <p role="status" className={styles.sub}>{text.heldNote.replace("{date}", wordDate(read.heldAt, region))}</p>}
        </div>
        {onChooseSlot && <button type="button" className={styles.act} data-opens onClick={onChooseSlot}>{text.chooseSlot}</button>}
      </section>
      {/* Live regions present from the first render, so the outcome of a send is announced when written into them. */}
      <p role="status">{notice?.tone === "status" ? notice.message : ""}</p>
      <p role="alert" className={sheet.error}>{notice?.tone === "alert" ? notice.message : ""}</p>
      {/* Before the talk its topics come first; after it, what was agreed. */}
      <div className={styles.cols}>{read.heldAt === null ? [main, side] : [side, main]}</div>
    </div>
  );
}

/** The big day number beside the agreed time, in the reader's own zone. */
function dayOfMonth(at: string, timeZone: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric" }).format(date);
}

/** One explanation's field; `about` is the question it answers, said with the label but not drawn twice. */
function Answer({ label, about, value, error, busy, onChange }: { label: string; about?: string; value: string; error: string | null; busy: boolean; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className={sheet.field}>
      <label htmlFor={id} className={look.sr}>{label}{about ? <span className={look.sr}>: {about}</span> : null}</label>
      <textarea id={id} rows={3} autoFocus value={value} readOnly={busy} aria-busy={busy || undefined} aria-invalid={error !== null || undefined}
        aria-describedby={error === null ? undefined : `${id}-note`} onChange={(e) => onChange(e.target.value)} />
      {error !== null && <p id={`${id}-note`} className={sheet.error}>{error}</p>}
    </div>
  );
}
