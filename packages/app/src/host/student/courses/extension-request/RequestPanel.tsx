"use client";

// NF-S-PRODULJ-WEB: the student's request for a longer deadline ("Zatraži produljenje" by a task's deadline, in
// the course and on the desk) or for a late submission ("Zatraži kasnu predaju", on the step that closed). ARH-E1:
// an extension is read and filed through student.extension-request(s) with a reason from the closed list (N-13); a
// late submission and a withdrawal stay on student.deadline-request(s), which the extension contract lacks. The
// state comes through the port; a success is said only after the server's
// answer (B-6), and a request that waits can be withdrawn. No mark of suspicion or penalty (PRODUCT section 5).
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, DateTimeInput, Select, TextArea } from "@ductura/ui";

import { createApi, goToSignIn } from "../../../../../../../src/client/api";
import {
  EXTENSION_REASONS, fileDeadlineRequest, latestRequest, pendingRequest, readRequestsOf, withdrawDeadlineRequest,
  type FileOutcome, type RequestDraft, type StudentDeadlineRequest, type StudentRequestKind, type WithdrawOutcome,
} from "../../../../../../../src/client/student-deadline-requests";
import type { Read } from "../../../../../../../src/client/submission";
import { requestText as t } from "./messages.hr";
import styles from "../coursePage.module.css";
import { approvedLine, draftFrom, pendingLine, problemText, type Problem } from "./model";

export type RequestsRead = Read<{ kind: "ready"; requests: readonly StudentDeadlineRequest[] }>;

/** The three calls the panel makes; the server's by default, a recorded one in tests. */
export type RequestPort = {
  /** The requests of one kind: an extension from the extension contract, a late submission from the old list. */
  readonly read: (assignmentId: string, kind: StudentRequestKind) => Promise<RequestsRead>;
  readonly file: (assignmentId: string, draft: RequestDraft) => Promise<FileOutcome>;
  readonly withdraw: (assignmentId: string, requestId: string) => Promise<WithdrawOutcome>;
};

export const serverPort: RequestPort = {
  read: (id, kind) => readRequestsOf(createApi(), id, kind),
  file: (id, draft) => fileDeadlineRequest(createApi(), id, draft),
  withdraw: (id, requestId) => withdrawDeadlineRequest(createApi(), id, requestId),
};

type Note = { readonly tone: "status" | "alert"; readonly bold: string; readonly rest: string | null };

export type RequestPanelProps = {
  readonly assignmentId: string;
  /** "extension" by the deadline, "late_exception" on the step whose deadline has passed. */
  readonly kind: StudentRequestKind;
  /** The deadline in force; an extension must be proposed after it. */
  readonly dueAt: string | null;
  readonly now?: number;
  readonly port?: RequestPort;
  /** Called after the server confirmed a change, so the page can read its own deadline again. */
  readonly onChanged?: () => void;
};

export default function RequestPanel({ assignmentId, kind, dueAt, now, port = serverPort, onChanged }: RequestPanelProps) {
  const [read, setRead] = useState<RequestsRead | null>(null);
  const [form, setForm] = useState(false);
  const [due, setDue] = useState("");
  const [reason, setReason] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState<"send" | "withdraw" | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const fieldId = useId();
  const live = useRef(true);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const load = useCallback(async () => {
    setRead(null);
    const answer = await port.read(assignmentId, kind);
    if (live.current) setRead(answer);
  }, [assignmentId, kind, port]);
  useEffect(() => { void load(); }, [load]);

  const title = kind === "late_exception" ? t.titleLate : t.titleExtension;
  const openLabel = kind === "late_exception" ? t.openLate : t.openExtension;
  const requests = read?.kind === "ready" ? read.requests : [];
  const waiting = pendingRequest(requests, kind);
  const last = waiting === null ? latestRequest(requests, kind) : null;

  async function send() {
    if (busy !== null) return;
    const made = draftFrom({ kind, due, reason, reasonId, dueAt, now: now ?? Date.now() });
    if ("problem" in made) return setProblem(made.problem);
    setProblem(null);
    setBusy("send");
    const outcome = await port.file(assignmentId, made.draft);
    if (!live.current) return;
    setBusy(null);
    if (outcome.kind === "poslano") {
      setNote({ tone: "status", bold: t.sent, rest: t.sentRest });
      setForm(false); setDue(""); setReason(""); setReasonId("");
      onChanged?.();
      void load();
    } else if (outcome.kind === "session-expired") {
      setNote({ tone: "alert", bold: t.signedOut, rest: null });
    } else if (outcome.kind === "greska") {
      if (outcome.code === "already_open") { setNote({ tone: "status", bold: t.alreadyOpen, rest: t.alreadyOpenRest }); setForm(false); void load(); }
      else if (outcome.code === "not_open") setNote({ tone: "alert", bold: t.notOpen, rest: null });
      else if (outcome.code === "not_found") setNote({ tone: "alert", bold: t.notFound, rest: null });
      else setNote({ tone: "alert", bold: t.refused, rest: t.refusedRest });
    } else {
      setNote({ tone: "alert", bold: t.unknown, rest: t.unknownRest });
    }
  }

  async function withdraw(request: StudentDeadlineRequest) {
    if (busy !== null) return;
    setBusy("withdraw");
    const outcome = await port.withdraw(assignmentId, request.id);
    if (!live.current) return;
    setBusy(null);
    if (outcome.kind === "povuceno") { setNote({ tone: "status", bold: t.withdrawn, rest: null }); onChanged?.(); void load(); }
    else if (outcome.kind === "session-expired") setNote({ tone: "alert", bold: t.signedOut, rest: null });
    else if (outcome.kind === "greska") {
      if (outcome.code === "already_decided") { setNote({ tone: "status", bold: t.withdrawDecided, rest: t.withdrawDecidedRest }); void load(); }
      else setNote({ tone: "alert", bold: t.notFound, rest: null });
    } else setNote({ tone: "alert", bold: t.withdrawUnknown, rest: t.withdrawUnknownRest });
  }

  const here = () => (typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`);
  const showOpener = read?.kind === "ready" && waiting === null && !form;

  return (
    <section className={styles.requestPanel} aria-label={title} data-testid="produljenje-panel" data-kind={kind}>
      {read?.kind === "ready" && <p className={styles.requestHead} aria-hidden="true">{title}</p>}
      {read === null && <p className="note" role="status">{t.loading}</p>}
      {read !== null && read.kind === "session-expired" && (
        <>
          <p className="note" role="alert">{t.signedOut}</p>
          <Button tone="secondary" onClick={() => goToSignIn(here())}>{t.signIn}</Button>
        </>
      )}
      {read !== null && (read.kind === "greska" || read.kind === "nepoznato") && (
        <>
          <p className="note" role="alert">{read.kind === "greska" ? t.notFound : t.unavailable}</p>
          <Button tone="secondary" onClick={() => void load()}>{t.retry}</Button>
        </>
      )}
      {waiting !== null && (
        <div data-testid="produljenje-stanje" data-state="pending">
          <p className="note"><b>{t.pending}</b> {pendingLine(waiting)}</p>
          <Button tone="secondary" busy={busy === "withdraw"} onClick={() => void withdraw(waiting)}>{busy === "withdraw" ? t.withdrawing : t.withdraw}</Button>
        </div>
      )}
      {last !== null && last.state === "approved" && (
        <p className="note" data-testid="produljenje-stanje" data-state="approved"><b>{t.approved}</b> {approvedLine(last)}{last.response === null ? null : <> {t.teacherAnswer}: {last.response}</>}</p>
      )}
      {last !== null && last.state === "declined" && (
        <p className="note" data-testid="produljenje-stanje" data-state="declined"><b>{t.declined}</b>{last.response === null ? null : <> {t.teacherAnswer}: {last.response}</>} {t.again}</p>
      )}
      {note !== null && (
        <p className="note" role={note.tone === "alert" ? "alert" : "status"} data-testid="produljenje-poruka"><b>{note.bold}</b>{note.rest === null ? null : <> {note.rest}</>}</p>
      )}
      {note?.bold === t.unknown && <Button tone="secondary" onClick={() => void load()}>{t.check}</Button>}
      {showOpener && <Button ref={opener} tone="secondary" onClick={() => { setForm(true); setNote(null); }}>{openLabel}</Button>}
      {form && read?.kind === "ready" && (
        <form className={styles.requestForm} noValidate aria-label={title} onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className={styles.requestField}>
            <label className={styles.requestLabel} htmlFor={`${fieldId}-rok`}>{kind === "late_exception" ? t.dueFieldLate : t.dueField}</label>
            <DateTimeInput type="datetime-local" id={`${fieldId}-rok`} value={due} onChange={(e) => setDue(e.target.value)}
              aria-describedby={`${fieldId}-rok-hint`} aria-invalid={problem === "needDue" || problem === "dueNotLater" || problem === "dueNotFuture" || undefined} />
            <p className={styles.requestMeta} id={`${fieldId}-rok-hint`}>{t.dueHint}</p>
          </div>
          {kind === "extension" && (
            <Select label={t.reasonKindField} placeholder={t.reasonKindPlaceholder} value={reasonId}
              options={EXTENSION_REASONS.map((value) => ({ value, label: t.reasonKinds[value] }))}
              onChange={(e) => setReasonId(e.target.value)} aria-invalid={problem === "needReasonId" || undefined} />
          )}
          <TextArea label={t.reasonField} hint={t.reasonHint} value={reason} rows={3} onChange={(e) => setReason(e.target.value)}
            invalid={problem === "needReason" || problem === "reasonTooLong" || problem === "reasonBad"} />
          <p className={styles.requestMeta}>{t.medical}</p>
          {problem !== null && <p className="note" role="alert">{problemText(problem)}</p>}
          <div className={styles.requestActs}>
            <Button type="submit" busy={busy === "send"}>{busy === "send" ? t.sending : t.send}</Button>
            <Button type="button" tone="secondary" onClick={() => { setForm(false); setProblem(null); opener.current?.focus(); }}>{t.cancel}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
