"use client";

import { Button, Dialog, TextArea } from "@ductura/ui";
import { useState } from "react";

import { useUnsentSource } from "../../shared/unsent/unsent-source";
import stack from "../work/card-stack.module.css";
import styles from "./close-question.module.css";
import { interviewMessages as text } from "./messages.hr";
import { closingError, closingFailure } from "./model";
import type { InterviewOutcome, InterviewPreparation, InterviewQuestion, InterviewTeacherPort } from "./port";

/** What the teacher chose and wrote so far; `systemError` is null until they answer the first question. */
export type ClosingDraft = { readonly systemError: boolean | null; readonly reason: string };
const EMPTY: ClosingDraft = { systemError: null, reason: "" };

type Props = {
  port: InterviewTeacherPort;
  documentId: string;
  questions: readonly InterviewQuestion[];
  /** The question being closed; null while no dialog is open. */
  questionId: string | null;
  /** By question, so a closed dialog keeps what was written. */
  drafts: Readonly<Record<string, ClosingDraft>>;
  onDraft: (questionId: string, draft: ClosingDraft | null) => void;
  /** What the server holds now; null when it could not be read. */
  readAgain: () => Promise<InterviewPreparation | null>;
  onDismiss: () => void;
  onClosed: () => void;
};

/**
 * OC-55: closing a question of the interview. The first step is whether the cause was a system error, with no
 * answer chosen beforehand; only then the reason. Closing is final and says nothing about the work.
 */
export default function CloseQuestion({ port, documentId, questions, questionId, drafts, onDraft, readAgain, onDismiss, onClosed }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [reasonError, setReasonError] = useState<string | undefined>();
  // All reasons share one label, so a kept text is offered with its question and never put back by itself.
  useUnsentSource((value) => {
    const of = Object.keys(drafts).find((key) => drafts[key]?.reason === value);
    return of === undefined ? null : { fill: false, about: questions.find((q) => q.id === of)?.questionText };
  });
  const question = questions.find((q) => q.id === questionId);
  if (question === undefined) return null;
  const { id, closing } = question;
  const draft = drafts[id] ?? EMPTY;

  const dismiss = () => {
    if (closing) onDraft(id, null);
    onDismiss();
  };
  const finish = () => { onDraft(id, null); onClosed(); };
  const send = async () => {
    const { systemError } = draft;
    const reason = draft.reason.trim();
    setError(undefined);
    setReasonError(undefined);
    if (systemError === null) { setError(text.closeCauseEmpty); return; }
    const invalid = closingError(reason);
    if (invalid !== null) { setReasonError(invalid); return; }
    setBusy(true);
    const out = await port.closeQuestion(documentId, id, { systemError, reason }).catch((): InterviewOutcome<never> => ({ kind: "unavailable" }));
    if (out.kind === "ok") { finish(); return; }
    // After a lost answer, and after the 409 of the attempt that follows one, only the server knows whether this closing was written.
    const now = out.kind === "conflict" || out.kind === "unavailable" ? (await readAgain())?.questions.find((q) => q.id === id)?.closing : undefined;
    if (now?.systemError === systemError && now.reason === reason) { finish(); return; }
    setBusy(false);
    setError(now ? text.closeAlready : closingFailure(out) ?? undefined);
  };

  return (
    <Dialog open title={text.closeTitle} onClose={dismiss} dismissible={!busy} error={error}
      actions={<>
        <Button tone="secondary" disabled={busy} onClick={dismiss}>{text.cancel}</Button>
        <Button busy={busy} disabled={closing !== undefined} onClick={() => void send()}>{busy ? text.closing : text.close}</Button>
      </>}>
      <div className={stack.stack}>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{question.questionText}</p>
        <fieldset className={styles.cause} disabled={busy}>
          <legend>{text.closeCause}</legend>
          {[true, false].map((value) => (
            <label key={String(value)}>
              <input type="radio" name="close-cause" checked={draft.systemError === value} onChange={() => { setError(undefined); onDraft(id, { ...draft, systemError: value }); }} />
              {value ? text.closeCauseYes : text.closeCauseNo}
            </label>
          ))}
        </fieldset>
        {draft.systemError !== null && (
          <TextArea label={text.closeReason} value={draft.reason} error={reasonError} readOnly={busy}
            onChange={(e) => onDraft(id, { ...draft, reason: e.target.value })} />
        )}
        <p>{text.closeNote}</p>
      </div>
    </Dialog>
  );
}
