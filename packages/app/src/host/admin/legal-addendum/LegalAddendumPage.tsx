"use client";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";
import { Button, CalmRow, CalmRows } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useStepUp } from "../../auth/StepUp";
import { useHost } from "../../context";
import type { Read } from "../../institution/reads";
import styles from "./addendum.module.css";
import LeaveGuard from "./LeaveGuard";
import { legalAddendumMessages as t } from "./messages.hr";
import { EMPTY_DRAFT, LANGUAGES, newestFirst, waits, type Draft, type Language, type Proposal } from "./model";
import ProposalForm, { fill } from "./ProposalForm";
import { useAddendumDates } from "./dates";
import { readAddendum, sendProposal, type Addendum, type AddendumVersion, type SendProblem } from "./read";

export const LEGAL_ADDENDUM_PATH = "/ustanova/pravni-dodatak";

/** /ustanova/pravni-dodatak: what is in force per language, every version with its state, and a new proposal. */
export default function LegalAddendumPage() {
  const { base } = useHost();
  const { date, day } = useAddendumDates();
  const stepUp = useStepUp();
  const [read, setRead] = useState<Read<Addendum> | { kind: "loading" }>({ kind: "loading" });
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [sent, setSent] = useState<number | null>(null);
  const [problem, setProblem] = useState<SendProblem | null>(null);
  const [writing, setWriting] = useState(false);
  const [shown, setShown] = useState<Language | null>(null);
  const propose = useRef<HTMLButtonElement>(null);
  const wrote = useRef(false);
  const reload = () => setAttempt((count) => count + 1);

  useEffect(() => {
    let active = true;
    void readAddendum().then((next) => {
      if (!active) return;
      setStale(next.kind !== "ok");
      // A failed refresh keeps the list on screen, and with it the form and its text.
      setRead((now) => (next.kind !== "ok" && now.kind === "ok" ? now : next));
    });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    if (read.kind === "signedOut") goToSignIn(appHref(base, LEGAL_ADDENDUM_PATH));
  }, [read.kind, base]);
  useEffect(() => {
    // The closed form gives the focus back to the button that opened it.
    if (wrote.current && !writing) propose.current?.focus();
    wrote.current = writing;
  }, [writing]);

  if (read.kind === "loading") return <p className={styles.note} role="status">{t.loading}</p>;
  if (read.kind !== "ok") {
    return (
      <div className={styles.page}>
        <p className={styles.note} role="alert">{t[read.kind]}</p>
        {read.kind === "unavailable" && <div><Button tone="secondary" onClick={() => { setRead({ kind: "loading" }); reload(); }}>{t.retry}</Button></div>}
      </div>
    );
  }

  const send = async (proposal: Proposal) => {
    setSent(null);
    setProblem(null);
    const answer = await sendProposal(proposal, stepUp.confirm);
    if (answer.kind === "sent") {
      setSent(answer.version);
      setDraft(EMPTY_DRAFT);
      setWriting(false);
    } else setProblem(answer.kind);
    if (answer.kind === "sent" || answer.kind === "conflict" || answer.kind === "unavailable") reload();
  };
  const { current, versions } = read.value;
  const dates = (row: AddendumVersion) => [
    fill(t.proposedAt, { date: date(row.proposedAt) }),
    fill(t.effectiveAt, { date: day(row.effectiveAt) }),
    row.decidedAt !== null && fill(t.decidedAt, { date: date(row.decidedAt) }),
    row.inForceAt !== null && fill(t.inForceAt, { date: day(row.inForceAt) }),
  ].filter(Boolean).join(", ");

  return (
    <div className={styles.page}>
      {stepUp.dialog}
      {draft.content.trim() !== "" && <LeaveGuard path={LEGAL_ADDENDUM_PATH} />}
      {writing ? (
        <ProposalForm draft={draft} onDraft={setDraft} waiting={waits(versions, draft.language)} onSend={send}
          onClose={() => { setWriting(false); setProblem(null); }}>
          {problem !== null && <p className={styles.note} role="alert">{t.problem[problem]}{problem === "enrol" && <> <a href={appHref(base, "/profil")}>{t.profile}</a></>}</p>}
        </ProposalForm>
      ) : <div className={styles.propose}><Button ref={propose} onClick={() => { setSent(null); setWriting(true); }}>{t.formTitle}</Button></div>}
      {sent !== null && <p className={styles.note} role="status">{fill(t.sent, { version: String(sent) })}</p>}
      <section aria-label={t.currentTitle}>
        <h2 className={styles.heading}>{t.currentTitle}</h2>
        <CalmRows dense label={t.currentTitle}>
          {LANGUAGES.map((language) => {
            const addendum = current[language];
            const open = shown === language;
            return (
              <CalmRow key={language} className={styles.row} marks={{ "data-open": String(open) }}
                title={<span className={styles.name}>{t.language[language]}</span>}
                meta={<span className={styles.meta}>{addendum === null ? t.currentNone : fill(t.currentSince, { version: String(addendum.version), date: day(addendum.inForceAt) })}</span>}
                actions={addendum === null ? undefined : (
                  <Button size="small" tone="quiet" className={styles.quiet} aria-expanded={open} aria-label={`${open ? t.hideText : t.showText}: ${t.language[language]}`}
                    onClick={() => setShown(open ? null : language)}>{open ? t.hideText : <>{t.showText} <span className={styles.arrow} aria-hidden="true">→</span></>}</Button>
                )}
                details={addendum !== null && open ? <p className={styles.text} lang={language}>{addendum.content}</p> : undefined} />
            );
          })}
        </CalmRows>
      </section>
      <section aria-label={t.versionsTitle}>
        <h2 className={styles.heading}>{t.versionsTitle}</h2>
        {stale && <p className={styles.note} role="alert">{t.stale} <Button size="small" tone="quiet" className={styles.quiet} onClick={reload}>{t.retry}</Button></p>}
        {versions.length === 0 ? <p className={styles.note}>{t.empty}</p> : (
          <CalmRows dense label={t.versionsTitle}>
            {newestFirst(versions).map((row) => (
              <CalmRow key={row.id} className={styles.row} meta={<span className={styles.meta}>{dates(row)}</span>} trail={<span className={styles.state}>{t.state[row.status]}</span>}
                title={<span className={styles.name}>{fill(t.version, { language: t.language[row.language], version: String(row.version) })}</span>} />
            ))}
          </CalmRows>
        )}
      </section>
    </div>
  );
}
