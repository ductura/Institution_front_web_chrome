"use client";

/**
 * One suggestion of a teacher's change as a card of the comments panel (N-08).
 * The student sees "Prihvati" and "Odbij" while it is pending; the teacher sees
 * "Povuci prijedlog" while it is pending. Text is rendered as React text, never
 * as HTML. The card changes nothing itself: the page passes `onDecide`.
 */

import { useId, useRef, useState } from "react";

import { editorSuggestionsHr as t } from "./messages.hr";
import styles from "./SuggestionCard.module.css";
import type { ActionOutcome, Decision } from "./suggestion-api";
import { REJECT_REASON_MAX, reasonToSend, type Suggestion } from "./suggestion";

export type Viewer = "student" | "teacher";
export const decisionsFor = (viewer: Viewer, suggestion: Pick<Suggestion, "state">): readonly Decision[] =>
  suggestion.state !== "pending" ? [] : viewer === "student" ? ["accept", "reject"] : ["withdraw"];

export const hintFor = (viewer: Viewer, state: Suggestion["state"]): string =>
  state === "pending" ? (viewer === "student" ? t.hint.pendingStudent : t.hint.pendingTeacher) : t.hint[state];

/**
 * E27: the optional reason of a rejection. Closed it is one small button, so rejecting stays one
 * click; the text is sent only with "Odbij" (the caller reads it with `reasonToSend`).
 */
export function RejectReason({ value, onChange, disabled = false }: {
  value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(value !== "");
  const id = useId();
  if (!open) return (
    <button type="button" className={styles.reasonAdd} data-reason-add="" disabled={disabled} onClick={() => setOpen(true)}>{t.reason.add}</button>
  );
  return (
    <div className={styles.reason}>
      <label htmlFor={id}>{t.reason.label}</label>
      <input id={id} type="text" dir="auto" autoFocus autoComplete="off" maxLength={REJECT_REASON_MAX} disabled={disabled}
        aria-describedby={`${id}-hint`} value={value} onChange={(e) => onChange(e.target.value)} />
      <span id={`${id}-hint`}>{t.reason.hint}</span>
    </div>
  );
}

export function SuggestionCard({ suggestion, viewer, onDecide, readOnly = false, offersReason = false }: {
  suggestion: Suggestion; viewer: Viewer; onDecide: (decision: Decision, reason?: string) => Promise<ActionOutcome>;
  /** The card is only read (a submitted work): the hint stays, no action is offered. */
  readOnly?: boolean;
  /** The server takes a reason with a rejection (E27). */
  offersReason?: boolean;
}) {
  const [busy, setBusy] = useState<Decision | null>(null);
  const sending = useRef(false);
  const [reason, setReason] = useState("");
  const actions = readOnly ? [] : decisionsFor(viewer, suggestion);
  const [error, setError] = useState<ActionOutcome | null>(null);
  const run = async (decision: Decision) => {
    if (sending.current || !actions.includes(decision)) return;
    sending.current = true;
    setBusy(decision);
    setError(null);
    try {
      const why = decision === "reject" && offersReason ? reasonToSend(reason) : undefined;
      const out = await (why === undefined ? onDecide(decision) : onDecide(decision, why));
      if (out !== "ok") setError(out);
    } catch {
      setError("unavailable");
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };
  const label: Record<Decision, string> = { accept: t.accept, reject: t.reject, withdraw: t.withdraw };
  return (
    <article className={styles.card} data-state={suggestion.state}>
      <div className={styles.head}>
        <b>{t.number.replace("{n}", String(suggestion.number))}</b>
        <span>{t.teacher}</span>
        <span className={styles.state}>{t.state[suggestion.state]}</span>
      </div>
      <dl className={styles.change}>
        <dt>{t.original}</dt>
        <dd><del dir="auto">{suggestion.anchor.quote}</del></dd>
        <dt>{t.proposal}</dt>
        <dd>{suggestion.replacement === "" ? <em>{t.deletion}</em> : <>
          {!suggestion.replacement.trim() && <em>{t.spaces}</em>}
          <ins dir="auto">{suggestion.replacement}</ins>
        </>}</dd>
      </dl>
      <p className={styles.hint}>{hintFor(viewer, suggestion.state)}</p>
      {suggestion.rejectReason !== undefined && <p className={styles.given} data-reject-reason="" dir="auto">{t.reason.given.replace("{reason}", () => suggestion.rejectReason!)}</p>}
      {error === "pending" ? <p role="status">{t.toast.pending}</p>
        : error && error !== "ok" ? <p className={styles.error} role="alert">{error === "invalid" && reasonToSend(reason) ? t.reasonRefused : t.errors[error]}</p> : null}
      {offersReason && actions.includes("reject") && <RejectReason value={reason} onChange={setReason} disabled={busy !== null || error === "pending"} />}
      {actions.length > 0 && <div className={styles.actions} aria-busy={busy !== null}>
        {actions.map((d) => (
          <button key={d} type="button" data-decision={d} disabled={busy !== null || error === "pending"}
            onClick={() => void run(d)}>{busy === d ? t.sending : label[d]}</button>
        ))}
      </div>}
    </article>
  );
}
