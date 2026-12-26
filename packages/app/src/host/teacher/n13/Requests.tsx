"use client";

import { useId, useState, type ButtonHTMLAttributes } from "react";
import { Button, Select, TextArea } from "@ductura/ui";

import type { DeadlineRequest, DecisionDraft, DecisionOutcome } from "../../../../../../src/client/deadline-requests";
import { momentHr } from "../n12/model";
import styles from "./deadline-extension-layout.module.css";
import { n13Messages as t } from "./messages.hr";
import { kindText, openRequests, type RequestsRead } from "./requests-api";

const text = t.requests;
const REASONS = [
  { value: "justified", label: t.reasons.justified },
  { value: "technical", label: t.reasons.technical },
  { value: "agreement", label: t.reasons.agreement },
] as const;

/** The request decided: its kind picks the contract (an extension or a late submission, ARH-E1). */
export type DecideRequest = (request: Pick<DeadlineRequest, "id" | "kind">, draft: DecisionDraft) => Promise<DecisionOutcome>;

/** A quiet action of the inbox: plain text without a frame or a surface; the gold arrow only where it opens something. */
function Action({ opens = false, busy = false, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { opens?: boolean; busy?: boolean }) {
  return <button type="button" className={styles.requestAction} data-opens={opens || undefined} aria-busy={busy || undefined} {...rest} />;
}

/** The decision opens inline and can be folded without losing a drafted response. */
function RequestRow({ request, who, decide, disabled }: {
  request: NonNullable<Exclude<RequestsRead, "unavailable">>[number]; who: string; decide: DecideRequest; disabled: boolean;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  // The reason the student named (N-13; both kinds have one) is offered as the approval's reason; the teacher may change it.
  const [reasonId, setReasonId] = useState<string>(request.reasonId ?? "");
  const [response, setResponse] = useState("");
  // The request comes first: a field appears only for the decision it belongs to.
  const [mode, setMode] = useState<"approve" | "decline" | null>(null);
  const [wantsNote, setWantsNote] = useState(false);
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const late = request.kind === "late_exception";
  const tooLong = response.trim().length > 500;

  const choose = (next: "approve" | "decline") => { setProblem(null); setMode(next); };

  async function send(decision: "approve" | "decline") {
    if (busy !== null || disabled) return;
    if (tooLong) return setProblem(text.tooLong);
    if (decision === "approve" && reasonId === "") return setProblem(text.needReason);
    if (decision === "decline" && response.trim() === "") return setProblem(text.needResponse);
    setProblem(null);
    setBusy(decision);
    try {
      await decide({ id: request.id, kind: request.kind }, decision === "approve" ? { decision, reasonId, response } : { decision, response });
    } finally {
      setBusy(null);
    }
  }

  return (
    <li data-testid="n13-request">
      <div className={styles.requestLine}>
        <div>
          <strong>{who}</strong>
          <span className={styles.subline}>{late ? text.rowLate : text.rowExtension}, {text.until} {momentHr(request.proposedAt)}</span>
        </div>
        <Action opens={!expanded} aria-expanded={expanded} aria-controls={panelId}
          onClick={() => setExpanded(!expanded)}>{expanded ? t.hide : t.review}</Action>
      </div>
      <div className={styles.decision} id={panelId} hidden={!expanded} role="group" aria-label={text.decideRow(who)}>
          <p>{kindText(request)}, {text.askedAt} {momentHr(request.createdAt)}</p>
          <p>{text.proposed} {momentHr(request.proposedAt)}</p>
          <p className="meta">{text.reasonOf}: {REASONS.find((r) => r.value === request.reasonId)?.label}{request.reasonId ? ". " : ""}{request.reason}</p>
          <p className="meta">{late ? text.proposedHintLate : text.proposedHint} {text.privacy}</p>
          <div className={styles.choice}>
            <Action opens={mode !== "approve"} aria-pressed={mode === "approve"} disabled={busy !== null} onClick={() => choose("approve")}>{text.approve}</Action>
            <Action opens={mode !== "decline"} aria-pressed={mode === "decline"} disabled={busy !== null} onClick={() => choose("decline")}>{text.decline}</Action>
          </div>
          {mode === "approve" && <Select label={text.approveReason} placeholder={text.approveReasonPlaceholder} value={reasonId}
            options={REASONS.map((r) => ({ ...r }))} onChange={(e) => setReasonId(e.target.value)} />}
          {mode === "approve" && !wantsNote && response === "" &&
            <div><Action opens onClick={() => setWantsNote(true)}>{text.addNote}</Action></div>}
          {(mode === "decline" || (mode === "approve" && (wantsNote || response !== ""))) &&
            <TextArea label={text.response} hint={text.responseHint} value={response} rows={2} onChange={(e) => setResponse(e.target.value)} />}
          {problem !== null && <p className="note" role="alert">{problem}</p>}
          {mode !== null && <div>
            <Action opens busy={busy !== null} onClick={() => void send(mode)}>
              {busy !== null ? text.deciding : mode === "approve" ? text.confirmApprove : text.confirmDecline}
            </Action>
          </div>}
      </div>
    </li>
  );
}

/**
 * The open requests of the assignment; a failed read says so with a button, never "Nema otvorenih zahtjeva".
 * DIZ-MIRNO-ZAHTJEVI: the requests wait for the teacher's decision, so they come first on the page as calm rows.
 * No highlighted surface: each request has its own form, and the group's place and count already say it is first.
 */
export function RequestsInbox({ read, nameOf, decide, onRetry, disabled }: {
  read: RequestsRead; nameOf: (studentId: string) => string; decide: DecideRequest; onRetry: () => void; disabled: boolean;
}) {
  const open = read === null || read === "unavailable" ? [] : openRequests(read);
  const counted = read !== null && read !== "unavailable" && open.length > 0;
  return (
    <section aria-label={text.title}>
      <div className={styles.heading}>
        <h2>{text.title}</h2>
        {counted && <span className={styles.count} data-testid="n13-requests-count">
          <span className={styles.sr}>{text.open}: </span>{open.length}
        </span>}
      </div>
        {read === null ? <p className="note" role="status">{text.loading}</p> : read === "unavailable" ? (
          <>
            <p className="note" role="alert">{text.unavailable}</p>
            <div className="sb-acts"><Action opens onClick={onRetry}>{t.retry}</Action></div>
          </>
        ) : open.length === 0 ? <p className="note" data-testid="n13-requests-empty">{text.empty}</p> : (
          <ul className={styles.rows} aria-label={text.title}>
            {open.map((r) => <RequestRow key={r.id} request={r} who={nameOf(r.studentId)} decide={decide} disabled={disabled} />)}
          </ul>
        )}
    </section>
  );
}
