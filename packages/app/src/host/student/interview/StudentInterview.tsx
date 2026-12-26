"use client";

import { useEffect, useId, useState } from "react";
import { Button, TextField } from "@ductura/ui";

import { interviewMessages as text } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { afterAttach, afterSend, attachNote, canAttach, explanationError, orderedQuestions, paragraphLabel, sendExplanation, shownDate } from "./model";
import type { InterviewPort, InterviewRead } from "./port";
import Agreements from "./Agreements";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { leafDate } from "../home/format";
import { homeText } from "../home/messages.hr";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import styles from "./Interview.module.css";

type Ready = Extract<InterviewRead, { kind: "ready" }>;

/**
 * Student's page for a teacher's invitation to a talk about the work (WEB-1531, PIL-K-RAZGOVOR). The
 * student sees the questions the server reveals to them and may write explanations; notes only while the
 * port has a route for them. The fixed notice says the talk is not an accusation; the page never shows an
 * outcome, grade or suspicion. Before the invitation the server answers 403, shown as "not yet scheduled".
 */
export default function StudentInterview({ port, documentId, assignmentId, onChooseSlot, onSignedOut, onNotFound, initial = null }: {
  port: InterviewPort; documentId: string;
  /** The assignment whose plan takes what was agreed; without it the agreements are not shown. */
  assignmentId?: string; onChooseSlot?: () => void; onSignedOut?: () => void; onNotFound?: () => void;
  /** A read already in hand (the tests); the page then reads again only on retry. */
  initial?: InterviewRead | null;
}) {
  const region = useRegion("hr");
  const [read, setRead] = useState<InterviewRead | null>(initial);
  const [attempt, setAttempt] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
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
  if (read.kind === "notInvited") return <p role="status" className={look.state}>{text.notInvited}</p>;
  if (read.kind !== "ready") {
    return <div className={look.state}><LoadAlert body={text.unavailable} retry={{ label: text.retry, onRetry: () => { setRead(null); setAttempt((n) => n + 1); } }} /></div>;
  }

  const shown: Ready = read;
  const send = async (key: string, questionId: string | null) => {
    setPending(key);
    setNotice(null);
    const result = await sendExplanation(port, documentId, questionId, drafts[key] ?? "");
    setPending(null);
    if (result.kind === "signedOut") { onSignedOut?.(); return; }
    if (result.kind === "notFound") { onNotFound?.(); return; }
    // 403 on a send: read the talk again; a withdrawn invitation then shows as not scheduled, the draft stays.
    if (result.kind === "notInvited") setAttempt((n) => n + 1);
    const next = afterSend(shown, result);
    setRead(next.read);
    setNotice({ tone: next.sent ? "status" : "alert", message: next.message });
    if (next.sent) setDrafts((d) => ({ ...d, [key]: "" }));
  };

  const attach = async (file: File | undefined) => {
    if (!file || attaching) return;
    setNotice(null);
    setAttaching(true);
    const result = await attachNote(port, documentId, file);
    setAttaching(false);
    if (result.kind === "invalid") { setFileError(result.message); return; }
    setFileError(undefined);
    if (result.kind === "signedOut") { onSignedOut?.(); return; }
    const next = afterAttach(shown, result);
    setRead(next.read);
    setNotice({ tone: next.saved ? "status" : "alert", message: next.message });
    // A held interview (409) ends the action: read the server's held state again.
    if (result.kind === "held") setAttempt((n) => n + 1);
  };

  const box = (key: string, questionId: string | null, label: string, about?: string) => {
    const value = drafts[key] ?? "";
    const error = value.trim() === "" ? null : explanationError(value);
    return (
      <div className={styles.answer}>
        <Answer label={label} about={about} value={value} error={error} busy={pending === key} onChange={(next) => setDrafts((d) => ({ ...d, [key]: next }))} />
        <Button tone="secondary" busy={pending !== null} disabled={explanationError(value) !== null} onClick={() => void send(key, questionId)}>
          {pending === key ? text.sending : text.send}
        </Button>
      </div>
    );
  };
  const given = (questionId: string | null) => read.explanations.filter((e) => e.questionId === questionId)
    .map((e) => <blockquote key={e.id} className={`${sheet.sheet} ${styles.given}`}><p>{e.text}</p></blockquote>);

  const agreed = assignmentId !== undefined && port.agreements !== undefined && (
    <Agreements read={port.agreements} documentId={documentId} assignmentId={assignmentId} held={read.heldAt !== null} onSignedOut={onSignedOut} />
  );
  const slot = read.slot;
  const leaf = slot ? leafDate(slot.at) : null;
  return (
    <>
      <p className={styles.lead}><strong>{read.workTitle ? `${text.title}, ${read.workTitle}` : text.title}.</strong> {text.notice}</p>
      <div className={styles.desk}>
        <div className={styles.main}>
          {/* Live regions present from the first render, so the outcome of a send is announced when written into them. */}
          <p role="status">{notice?.tone === "status" ? notice.message : ""}</p>
          <p role="alert" className={sheet.error}>{notice?.tone === "alert" ? notice.message : ""}</p>
          {read.heldAt !== null && agreed}
          <section>
            <h2 className={sheet.head}>{text.questionsTitle}</h2>
            {read.questions.length === 0 ? <p className={look.quiet}>{text.noQuestions}</p> : (
              <ol className={styles.questions}>
                {orderedQuestions(read.questions).map((q) => (
                  <li key={q.id}>
                    <p className={look.quiet}>{paragraphLabel(q.paragraphRef)}
                      {q.paragraphExcerpt ? `, ${q.paragraphExcerpt}` : ""}</p>
                    <p className={styles.question}>{q.text}</p>
                    {given(q.id)}
                    {box(`q-${q.id}`, q.id, text.explanationLabel, `${paragraphLabel(q.paragraphRef)}, ${q.text}`)}
                  </li>
                ))}
              </ol>
            )}
          </section>
          {/* Before the talk its topics come first; after it, what was agreed. */}
          {read.heldAt === null && agreed}
          <section className={sheet.part}>
            <h2>{text.explanationsTitle}</h2>
            {given(null)}
            {box("general", null, text.explanationGeneral)}
          </section>
        </div>

        <div className={styles.aside}>
          <section>
            <h2 className={sheet.head}>{text.slotTitle}</h2>
            {slot && leaf && <p className={`${sheet.big} ${sheet.gap}`} aria-hidden="true"><b>{leaf.day}</b><span><strong>{homeText.monthsShort[leaf.month - 1]}</strong></span></p>}
            <p className={sheet.gap}>{slot ? `${text.slotAt}: ${[slot.place, shownDate(slot.at, region)].filter((part) => part !== "").join(", ")}` : text.slotNone}</p>
            {read.heldAt && <p role="status">{text.heldNote.replace("{date}", shownDate(read.heldAt, region))}</p>}
            {onChooseSlot && <p className={sheet.gap}><button type="button" className={look.btn} onClick={onChooseSlot}>{text.chooseSlot}</button></p>}
          </section>
          {(read.attachments.length > 0 || (port.attachNote !== undefined && canAttach(read))) && (
            <section className={`${sheet.part} ${styles.notes}`}>
              {port.attachNote !== undefined && canAttach(read) && (
                <>
                  <TextField label={text.attachNote} type="file" accept=".pdf,.txt" disabled={attaching} invalid={fileError ? true : undefined}
                    onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ""; }} />
                  <p className={sheet.fine}>{text.attachNoteHint}</p>
                  {attaching && <p role="status">{text.attaching}</p>}
                  {fileError && <p role="alert" className={sheet.error}>{fileError}</p>}
                </>
              )}
              {read.attachments.map((name) => <p key={name}>{text.attached}: {name}</p>)}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/** One explanation's field; `about` is the question it answers, said with the label but not drawn twice. */
function Answer({ label, about, value, error, busy, onChange }: { label: string; about?: string; value: string; error: string | null; busy: boolean; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className={sheet.field}>
      <label htmlFor={id}>{label}{about ? <span className={look.sr}>: {about}</span> : null}</label>
      <textarea id={id} rows={3} value={value} readOnly={busy} aria-busy={busy || undefined} aria-invalid={error !== null || undefined}
        aria-describedby={error === null ? undefined : `${id}-note`} onChange={(e) => onChange(e.target.value)} />
      {error !== null && <p id={`${id}-note`} className={sheet.error}>{error}</p>}
    </div>
  );
}
