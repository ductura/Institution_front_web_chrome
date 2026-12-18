"use client";

// NF-A-MENTOR-ZAMJENA-WEB: the card "Zamjena mentora" of N-16. The mentor proposes a substitute and a period (an administrator
// confirms), sees the state of each proposal and may end one; a teacher who substitutes sees the works held in a substitution
// with the period marked. Each read is its own: its failure says "unavailable" and never hides the rest of the page.
import { useEffect, useState } from "react";
import { Button, Select, Tag, TextField } from "@ductura/ui";
import styles from "./MentorshipsPage.module.css";

import { substitutionText as t } from "./messages.hr";
import {
  asMentor, asSubstitute, canEnd, endSubstitution, fullName, periodBody, periodText, proposeSubstitution, readSubstitutions,
  type ProposeOutcome, type Substitution, type SubstitutionCall, type SubstitutionState, type SubstitutionsRead,
} from "./substitution";

type Note = { tone: "status" | "alert"; text: string };
const TONE: Record<SubstitutionState, "accent" | "neutral" | "warn"> = {
  pending: "neutral", scheduled: "accent", active: "accent", expired: "neutral", declined: "warn", ended: "neutral",
};
const PROPOSE_NOTES: Record<Exclude<ProposeOutcome["kind"], "signedOut">, Note> = {
  proposed: { tone: "status", text: t.propose.proposed },
  notFound: { tone: "alert", text: t.propose.notFound },
  overlap: { tone: "alert", text: t.propose.overlap },
  invalid: { tone: "alert", text: t.propose.invalid },
  unknown: { tone: "alert", text: t.propose.unknown },
};

export type MentorshipChoice = { readonly mentorshipId: string; readonly name: string };

export function SubstitutionCard({ call, mentorships, onSignedOut }:
  { call: () => SubstitutionCall; mentorships: readonly MentorshipChoice[]; onSignedOut?: () => void }) {
  const [read, setRead] = useState<SubstitutionsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mentorshipId, setMentorshipId] = useState("");
  const [substituteId, setSubstituteId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [field, setField] = useState<Partial<Record<"mentorship" | "substitute" | "period", string>>>({});

  useEffect(() => {
    let live = true;
    void readSubstitutions(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") onSignedOut?.();
      setRead(result);
    });
    return () => { live = false; };
    // `call` is stable per mount; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const nameOfMentorship = (id: string): string => mentorships.find((m) => m.mentorshipId === id)?.name ?? t.mine.unnamedStudent;

  async function propose() {
    if (busy !== null) return;
    setNote(null);
    const problems: typeof field = {};
    if (mentorshipId === "") problems.mentorship = t.propose.mentorshipRequired;
    const period = periodBody({ substituteId, from, to });
    if (!period.ok) {
      if (period.problem === "substitute") problems.substitute = t.propose.substituteInvalid;
      else problems.period = period.problem === "tooLong" ? t.propose.tooLong : t.propose.periodInvalid;
    }
    setField(problems);
    if (!period.ok || mentorshipId === "") return;
    setBusy("propose");
    const outcome = await proposeSubstitution(call(), mentorshipId, period.body);
    setBusy(null);
    if (outcome.kind === "signedOut") { onSignedOut?.(); return; }
    setNote(PROPOSE_NOTES[outcome.kind]);
    if (outcome.kind === "proposed") { setSubstituteId(""); setFrom(""); setTo(""); }
    // After a conflict or a missing mentorship the list may be stale; after an unknown outcome it decides what happened.
    if (outcome.kind !== "invalid") setAttempt((n) => n + 1);
  }

  async function end(item: Substitution) {
    if (busy !== null) return;
    setNote(null);
    setBusy(item.substitutionId);
    const outcome = await endSubstitution(call(), item.substitutionId);
    setBusy(null);
    if (outcome.kind === "signedOut") { onSignedOut?.(); return; }
    setNote(outcome.kind === "ended" ? { tone: "status", text: t.mine.ended }
      : { tone: "alert", text: outcome.kind === "over" ? t.mine.endOver : outcome.kind === "notFound" ? t.mine.endNotFound : t.mine.endUnknown });
    setAttempt((n) => n + 1);
  }

  const mine = read?.kind === "ready" ? asMentor(read.items) : [];
  const substituting = read?.kind === "ready" ? asSubstitute(read.items) : [];
  return (
    // Daniel 18. 12.: a quiet fold, closed by default; the form inside is two short rows.
    <details className={styles.fold}>
      <summary>{t.title}</summary>
      <div className={styles.foldBody}>
      <p className={styles.quiet}>{t.lead}</p>
      {read === null && <p role="status" className={styles.quiet}>{t.loading}</p>}
      {(read?.kind === "unavailable" || read?.kind === "signedOut") && (
        <>
          <p role="alert">{read.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
          <p><Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
        </>
      )}
      {read?.kind === "ready" && (
        <>
          <h3 className={styles.h}>{t.mine.title}</h3>
          {mine.length === 0 ? <p className={styles.quiet}>{t.mine.empty}</p> : (
            <ul className={styles.rows}>
              {mine.map((item) => {
                const student = nameOfMentorship(item.mentorshipId);
                return (
                  <li key={item.substitutionId} data-testid="substitution-mine">
                    <strong>{t.mine.row(student, fullName(item.substituteName) ?? t.mine.unnamedTeacher)}</strong>{" "}
                    <Tag tone={TONE[item.status]}>{t.states[item.status]}</Tag>
                    <br />
                    <span>{periodText(item.startsAt, item.endsAt)}</span>
                    {canEnd(item) && (
                      <>
                        {" "}
                        <Button tone="quiet" busy={busy === item.substitutionId} disabled={busy !== null && busy !== item.substitutionId}
                          aria-label={t.mine.endFor(student)} onClick={() => void end(item)}>
                          {busy === item.substitutionId ? t.mine.ending : t.mine.end}
                        </Button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {substituting.length > 0 && (
            <>
              <h3 className={styles.h}>{t.substitute.title}</h3>
              <p className={styles.quiet}>{t.substitute.lead}</p>
              <ul className={styles.rows}>
                {substituting.map((item) => (
                  <li key={item.substitutionId} data-testid="substitution-held">
                    <strong>{t.substitute.row(t.workTypes[item.workType], fullName(item.mentorName) ?? t.student.unnamedMentor)}</strong>{" "}
                    <Tag tone={TONE[item.status]}>{t.states[item.status]}</Tag>
                    <br />
                    <span>{t.substitute.period(periodText(item.startsAt, item.endsAt))}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <h3 className={styles.h}>{t.propose.title}</h3>
      {mentorships.length === 0 ? <p className={styles.quiet}>{t.propose.noMentorships}</p> : (
        <div data-testid="substitution-form" className={styles.foldBody}>
          <div className={styles.fields}>
            <Select className={styles.wide} label={t.propose.mentorship} value={mentorshipId} error={field.mentorship}
              options={[{ value: "", label: t.propose.mentorshipPlaceholder }, ...mentorships.map((m) => ({ value: m.mentorshipId, label: m.name }))]}
              onChange={(event) => setMentorshipId(event.target.value)} />
            <TextField className={styles.wide} label={t.propose.substitute} hint={t.propose.substituteHint} error={field.substitute} value={substituteId}
              autoComplete="off" spellCheck={false} onChange={(event) => setSubstituteId(event.target.value)} />
          </div>
          <div className={styles.fields}>
            <TextField className={styles.date} label={t.propose.from} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            <TextField className={styles.date} label={t.propose.to} type="date" value={to} error={field.period} onChange={(event) => setTo(event.target.value)} />
            <Button tone="secondary" busy={busy === "propose"} disabled={busy !== null && busy !== "propose"} onClick={() => void propose()}>
              {busy === "propose" ? t.propose.sending : t.propose.button}
            </Button>
          </div>
        </div>
      )}
      {note !== null && (note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>)}
      </div>
    </details>
  );
}
