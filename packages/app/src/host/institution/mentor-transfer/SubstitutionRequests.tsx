"use client";

import { Button, CalmRow, CalmRows, Dialog } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import { RowMore } from "../../shared/RowMore";
import styles from "../InstitutionPanels.module.css";
import { PlainSection } from "../Plain";
import { RowAction } from "../RowAction";
import { dateOf, displayName } from "../views";
import { mentorTransferMessages } from "./messages.hr";
import { decideSubstitution, readRequests, type DecisionOutcome, type Read, type SubstitutionRequest } from "./transfer";

const t = mentorTransferMessages.requests;
const w = mentorTransferMessages.transfer.workTypes;
const fill = (text: string, values: Record<string, string>): string =>
  Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), text);

/** The period in whole days; the server's end is exclusive, so the last day is the one just before it. */
const periodOf = (row: SubstitutionRequest, substitute: string): string => {
  const end = Date.parse(row.endsAt) - 1;
  const from = dateOf(row.startsAt);
  const to = Number.isNaN(end) || end < Date.parse(row.startsAt) ? from : dateOf(new Date(end).toISOString());
  return fill(from === to ? t.rowDetailDay : t.rowDetail, { substitute, from, to });
};

const lineOf = (o: DecisionOutcome): { text: string; ok: boolean } => {
  switch (o.kind) {
    case "confirmed": return { text: t.outcome.confirmed, ok: true };
    case "declined": return { text: t.outcome.declined, ok: true };
    default: return { text: t.outcome[o.kind], ok: false };
  }
};

/** The temporary substitutions the administrator decides on (mentorship.substitution-decision.post). No work content is shown (§3). */
export function SubstitutionRequests() {
  const [state, setState] = useState<{ kind: "loading" } | Read<readonly SubstitutionRequest[]>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null);
  const [declining, setDeclining] = useState<SubstitutionRequest | null>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const ticket = useRef(0);

  useEffect(() => {
    const mine = ++ticket.current;
    void readRequests().then((read) => { if (mine === ticket.current) setState(read); });
  }, [attempt]);
  useEffect(() => { if (state.kind === "signedOut") goToSignIn(window.location.pathname); }, [state.kind]);
  // The decided row and its button leave the list, so the focus goes to what happened.
  useEffect(() => { if (result !== null) feedback.current?.focus(); }, [result]);

  const decide = useCallback(async (row: SubstitutionRequest, decision: "confirm" | "decline") => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(row.substitutionId);
    const outcome = await decideSubstitution(row.substitutionId, decision);
    inFlight.current = false;
    setBusy(null);
    setResult(lineOf(outcome));
    // Whatever the answer, the list is read again: what the server holds settles an unknown outcome.
    if (outcome.kind !== "signedOut" && outcome.kind !== "forbidden") setAttempt((n) => n + 1);
  }, []);

  const name = (n: SubstitutionRequest["mentorName"]) => displayName(n, t.unnamed);
  const titleOf = (row: SubstitutionRequest) => fill(t.row, { type: w[row.workType], mentor: name(row.mentorName) });
  const leave = () => setDeclining(null);
  let body;
  if (state.kind === "loading") body = <p role="status">{t.loading}</p>;
  else if (state.kind === "signedOut") body = null;
  else if (state.kind === "denied") body = <p role="alert">{t.denied}</p>;
  else if (state.kind === "unavailable") {
    body = <div role="alert"><p>{t.unavailable}</p><RowAction onClick={() => setAttempt((n) => n + 1)}>{t.retry}</RowAction></div>;
  } else if (state.kind === "ok" && state.value.length === 0) body = <p>{t.empty}</p>;
  else if (state.kind === "ok") {
    body = (
      <CalmRows dense label={t.title}>
        {state.value.map((row) => (
          <CalmRow key={row.substitutionId} className={styles.person} title={titleOf(row)}
            meta={periodOf(row, name(row.substituteName))}
            actions={<RowMore label={t.more} name={fill(t.moreFor, { mentor: name(row.mentorName) })} disabled={busy !== null}
              actions={[{ label: t.decline, name: fill(t.declineFor, { mentor: name(row.mentorName) }), danger: true, run: () => setDeclining(row) }]}>
              <RowAction aria-busy={busy === row.substitutionId || undefined} disabled={busy !== null}
                aria-label={fill(t.confirmFor, { mentor: name(row.mentorName) })} onClick={() => void decide(row, "confirm")}>{t.confirm}</RowAction>
            </RowMore>} />
        ))}
      </CalmRows>
    );
  }
  return (
    <PlainSection title={t.title}>
      <p>{t.lead}</p>
      {result === null ? null : (
        <div ref={feedback} tabIndex={-1} className={styles.roleResult}><p role={result.ok ? "status" : "alert"}>{result.text}</p></div>
      )}
      {body}
      <Dialog open={declining !== null} title={t.declineDialog.title} dismissible onClose={leave} initialFocus={safe}
        actions={<>
          <RowAction ref={safe} onClick={leave}>{t.declineDialog.cancel}</RowAction>
          <Button onClick={() => {
            leave();
            if (declining !== null) void decide(declining, "decline");
          }}>{t.declineDialog.confirm}</Button>
        </>}>
        {declining === null ? null : <p><strong>{titleOf(declining)}</strong><br />{periodOf(declining, name(declining.substituteName))}</p>}
        <p>{t.declineDialog.note}</p>
      </Dialog>
    </PlainSection>
  );
}
