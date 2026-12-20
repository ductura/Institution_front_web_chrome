"use client";

import { useId, useState } from "react";
import { Button, CalmGroup, CalmRow, CalmRows, Select, TextArea } from "@ductura/ui";

import type { DecisionDraft, DecisionOutcome } from "../../../../../../src/client/deadline-requests";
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

export type DecideRequest = (requestId: string, draft: DecisionDraft) => Promise<DecisionOutcome>;

/** The decision opens inline and can be folded without losing a drafted response. */
function RequestRow({ request, who, decide, disabled }: {
  request: NonNullable<Exclude<RequestsRead, "unavailable">>[number]; who: string; decide: DecideRequest; disabled: boolean;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(true);
  const [reasonId, setReasonId] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const tooLong = response.trim().length > 500;

  async function send(decision: "approve" | "decline") {
    if (busy !== null || disabled) return;
    if (tooLong) return setProblem(text.tooLong);
    if (decision === "approve" && reasonId === "") return setProblem(text.needReason);
    setProblem(null);
    setBusy(decision);
    try {
      await decide(request.id, decision === "approve" ? { decision, reasonId, response } : { decision, response });
    } finally {
      setBusy(null);
    }
  }

  return (
    <CalmRow marks={{ "data-testid": "n13-request" }} title={`${who}, ${kindText(request)}`}
      meta={`${text.proposed} ${momentHr(request.proposedAt)}, ${text.askedAt} ${momentHr(request.createdAt)}`}
      actions={<Button tone="quiet" aria-expanded={expanded} aria-controls={panelId}
        onClick={() => setExpanded(!expanded)}>{expanded ? t.hide : t.review}</Button>}
      details={(
        <div className={styles.decision} id={panelId} hidden={!expanded} role="group" aria-label={text.decideRow(who)}>
          <p className="meta">{text.reasonOf}: {request.reason}</p>
          <p className="meta">{text.proposedHint}</p>
          <Select label={text.approveReason} placeholder={text.approveReasonPlaceholder} value={reasonId} options={REASONS.map((r) => ({ ...r }))}
            onChange={(e) => setReasonId(e.target.value)} />
          <TextArea label={text.response} hint={text.responseHint} value={response} rows={2} onChange={(e) => setResponse(e.target.value)} />
          {problem !== null && <p className="note" role="alert">{problem}</p>}
          <div className="sb-acts">
            <Button onClick={() => void send("approve")} busy={busy === "approve"}>{busy === "approve" ? text.deciding : text.approve}</Button>
            <Button tone="secondary" onClick={() => void send("decline")} busy={busy === "decline"}>{busy === "decline" ? text.deciding : text.decline}</Button>
          </div>
        </div>
      )} />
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
      <CalmGroup foldable={false} headingLevel={2} heading={text.title} note={counted ? <span className={styles.count} data-testid="n13-requests-count">{text.open(open.length)}</span> : undefined}>
        <p className="note">{text.lead}</p>
        {read === null ? <p className="note" role="status">{text.loading}</p> : read === "unavailable" ? (
          <>
            <p className="note" role="alert">{text.unavailable}</p>
            <div className="sb-acts"><Button tone="secondary" onClick={onRetry}>{t.retry}</Button></div>
          </>
        ) : open.length === 0 ? <p className="note" data-testid="n13-requests-empty">{text.empty}</p> : (
          <CalmRows label={text.title}>
            {open.map((r) => <RequestRow key={r.id} request={r} who={nameOf(r.studentId)} decide={decide} disabled={disabled} />)}
          </CalmRows>
        )}
      </CalmGroup>
    </section>
  );
}
