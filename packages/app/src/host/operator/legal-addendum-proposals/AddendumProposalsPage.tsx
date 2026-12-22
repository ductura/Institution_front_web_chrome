"use client";

import { useEffect, useRef, useState } from "react";
import { Button, CalmRow, CalmRows, Dialog, formatDate, PageFrame, PageState } from "@ductura/ui";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { useStepUp } from "../../auth/StepUp";
import { useHost } from "../../context";
import type { FailedKind } from "../../institution/reads";
import { dateOptions, INSTITUTION_ZONE } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import pageStyles from "../operator-page.module.css";
import { LEGAL_ADDENDUM_PROPOSALS, SECURITY_KEY } from "../paths";
import { addendumProposalsMessages as t } from "./messages.hr";
import styles from "./proposals.module.css";
import { decide, readProposals, type Decided, type Proposal, type StepUpProblem, type Unreadable, type Waiting } from "./read";

type Asked = { readonly approve: boolean; readonly id: string; readonly name: string; readonly day: string };
type Note = Exclude<Decided, { kind: "signedOut" }>;

/** "01.02.2027." as Croatian writes it, "1. 2. 2027.", and never broken over two lines. */
const spaced = (text: string) => text.replace(/^0?(\d+)\.0?(\d+)\.(\d{4})\.$/, "$1.\u00a0$2.\u00a0$3.");
const institutionOf = (row: Proposal | Unreadable) => row.institutionName ?? row.institutionSlug ?? t.unknownInstitution;
const nameOf = (row: Proposal) => t.row(institutionOf(row), t.language[row.language], row.version);

/** /operater/pravni-dodaci (ARH-D3, D-301): the platform's lawyer approves or rejects the addenda the institutions propose. */
export default function AddendumProposalsPage() {
  const { role } = useHost();
  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-addendum-proposals">
      <PageFrame title={t.title} lede={t.lead}><Proposals /></PageFrame>
    </section>
  );
}

function Proposals() {
  const { base } = useHost();
  const { date, region } = useRegion("hr");
  const stepUp = useStepUp();
  const { confirm } = stepUp;
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [failure, setFailure] = useState<FailedKind | StepUpProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const safe = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    void readProposals(confirm).then((read) => {
      if (!live) return;
      if (read.kind === "ok") setWaiting(read.value);
      if (read.kind === "denied") setWaiting(null);
      setFailure(read.kind === "ok" ? null : read.kind);
      if (read.kind === "signedOut") goToSignIn(appHref(base, LEGAL_ADDENDUM_PROPOSALS));
    });
    return () => { live = false; };
  }, [attempt, base, confirm]);
  // The decided row leaves the list, so the focus goes to the outcome.
  useEffect(() => { if (note !== null) noteRef.current?.focus(); }, [note]);

  // A day of validity begins at midnight at the institution, so the reader's own zone never moves it.
  const day = (instant: string) => spaced(formatDate(instant, "hr", { ...dateOptions(region), timeZone: INSTITUTION_ZONE }));
  const again = () => { setFailure(null); setAttempt((n) => n + 1); };
  const profile = <> <a href={appHref(base, "/profil")}>{t.profile}</a></>;
  const key = <> <a href={appHref(base, SECURITY_KEY)}>{t.key}</a></>;

  async function send({ approve, id }: Asked) {
    if (working) return;
    // Closed first: the second-factor dialog may have to open in its place.
    setAsked(null);
    setNote(null);
    setWorking(true);
    const answer = await decide(id, approve, confirm);
    setWorking(false);
    if (answer.kind === "signedOut") { goToSignIn(appHref(base, LEGAL_ADDENDUM_PROPOSALS)); return; }
    setNote(answer);
    if (answer.kind === "approved" || answer.kind === "rejected" || answer.kind === "gone" || answer.kind === "unavailable") setAttempt((n) => n + 1);
  }

  if (waiting === null) {
    // The second factor may be asked for before the first list is there.
    if (failure === null || failure === "signedOut") return <><PageState kind="loading" label={t.loading} />{stepUp.dialog}</>;
    if (failure === "denied") return <p role="alert" className={styles.note}>{t.denied}{key}</p>;
    return (
      <>
        <p role="alert" className={styles.note}>{failure === "unavailable" ? t.unavailable : t.listStepUp[failure]}{failure === "enrol" && profile}</p>
        {failure !== "enrol" && <Button onClick={again}>{t.retry}</Button>}
      </>
    );
  }

  const ask = (approve: boolean, id: string, name: string, from = "") => (
    <Button size="small" tone="quiet" className={styles.quiet} disabled={working} aria-label={`${approve ? t.approve : t.reject}: ${name}`}
      onClick={() => setAsked({ approve, id, name, day: from })}>{approve ? t.approve : t.reject}</Button>
  );
  const outcome = (done: Note) => {
    if (done.kind === "approved") return done.inForceAt === null ? t.approved : t.approvedFrom(day(done.inForceAt));
    return done.kind === "rejected" ? t.rejected : t.problems[done.kind];
  };

  return (
    <div className={styles.page}>
      {note !== null && (
        <p ref={noteRef} tabIndex={-1} role={note.kind === "approved" || note.kind === "rejected" ? "status" : "alert"} className={styles.note}>
          {outcome(note)}{note.kind === "enrol" && profile}{note.kind === "forbidden" && key}
        </p>
      )}
      {failure !== null && failure !== "signedOut" && (
        <div role="alert" className={styles.note}>{t.stale} <Button size="small" tone="quiet" className={styles.quiet} onClick={again}>{t.retry}</Button></div>
      )}
      <section aria-busy={working || undefined}>
        <h2 className={styles.heading}>{t.list}</h2>
        {waiting.proposals.length + waiting.unreadable.length === 0 ? <p className={styles.empty}>{t.empty}</p> : (
          <CalmRows label={t.list}>
            {waiting.proposals.map((row) => (
              <CalmRow key={row.id} className={styles.row} title={<span className={styles.name}>{nameOf(row)}</span>}
                meta={<>
                  <span className={styles.line}>{t.dates(spaced(date(row.proposedAt)), day(row.effectiveAt))}</span>
                  {row.ownProposal && <span className={styles.line}>{t.own}</span>}
                </>}
                actions={<div className={styles.actions}>
                  <Button size="small" tone="quiet" className={styles.quiet} aria-expanded={open === row.id}
                    aria-label={`${open === row.id ? t.hideText : t.showText}: ${nameOf(row)}`}
                    onClick={() => setOpen(open === row.id ? null : row.id)}>{open === row.id ? t.hideText : t.showText}</Button>
                  {!row.ownProposal && <>{ask(true, row.id, nameOf(row), day(row.effectiveAt))}{ask(false, row.id, nameOf(row))}</>}
                </div>}
                details={open === row.id ? <p className={styles.text} lang={row.language}>{row.content}</p> : undefined} />
            ))}
            {waiting.unreadable.map((row) => (
              <CalmRow key={row.id} className={styles.row} title={<span className={styles.name}>{institutionOf(row)}</span>}
                meta={<>
                  <span className={styles.line}>{row.ownProposal === true ? `${t.unreadableOwn} ${t.own}` : t.unreadable}{row.ownProposal === null && ` ${t.authorUnknown}`}</span>
                  <span className={styles.line}>{t.mark(row.id)}</span>
                </>}
                actions={row.ownProposal === true ? undefined : <div className={styles.actions}>{ask(false, row.id, `${institutionOf(row)}, ${t.mark(row.id)}`)}</div>} />
            ))}
          </CalmRows>
        )}
        {waiting.truncated && <p className={styles.empty}>{t.truncated}</p>}
      </section>
      {asked !== null && (
        <Dialog open title={asked.approve ? t.approveTitle : t.rejectTitle} onClose={() => setAsked(null)} initialFocus={safe}
          actions={<>
            <Button ref={safe} tone="secondary" onClick={() => setAsked(null)}>{t.cancel}</Button>
            <Button tone="primary" onClick={() => void send(asked)}>{asked.approve ? t.approveConfirm : t.rejectConfirm}</Button>
          </>}>
          <p className={styles.about}>{asked.name}</p>
          <p>{asked.approve ? t.approveBody(asked.day) : t.rejectBody}</p>
        </Dialog>
      )}
      {stepUp.dialog}
    </div>
  );
}
