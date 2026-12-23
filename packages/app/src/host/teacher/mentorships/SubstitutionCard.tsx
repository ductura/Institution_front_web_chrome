"use client";

// NF-A-MENTOR-ZAMJENA-WEB: the card "Zamjena mentora" of N-16. The mentor proposes a substitute and a period (an administrator
// confirms), sees the state of each proposal and may end one; a teacher who substitutes sees the works held in a substitution
// with the period marked. Each read is its own: its failure says "unavailable" and never hides the rest of the page.
import { useEffect, useState } from "react";
import { Button, Card, Dialog, Select, Tag, TextField } from "@ductura/ui";

import { useFocusAfterWrite } from "../../shared/actions/focus-after-write";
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
  /** The confirmed substitution whose end waits for the mentor's confirmation. */
  const [ending, setEnding] = useState<Substitution | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const focus = useFocusAfterWrite<HTMLParagraphElement>(read);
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

  /** A proposal nobody has confirmed can simply be sent again; a confirmed substitution also takes the work from a colleague. */
  function askToEnd(item: Substitution) {
    if (item.status === "pending") void end(item);
    else setEnding(item);
  }

  async function end(item: Substitution) {
    if (busy !== null) return;
    setNote(null);
    setBusy(item.substitutionId);
    const outcome = await endSubstitution(call(), item.substitutionId);
    setBusy(null);
    setEnding(null);
    if (outcome.kind === "signedOut") { onSignedOut?.(); return; }
    setNote(outcome.kind === "ended" ? { tone: "status", text: t.mine.ended }
      : { tone: "alert", text: outcome.kind === "over" ? t.mine.endOver : outcome.kind === "notFound" ? t.mine.endNotFound : t.mine.endUnknown });
    focus.answered();
    setAttempt((n) => n + 1);
  }

  const mine = read?.kind === "ready" ? asMentor(read.items) : [];
  const substituting = read?.kind === "ready" ? asSubstitute(read.items) : [];
  return (
    <Card level={2} title={t.title}>
      <p>{t.lead}</p>
      {read === null && <p role="status">{t.loading}</p>}
      {(read?.kind === "unavailable" || read?.kind === "signedOut") && (
        <>
          <p role="alert">{read.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
          <p><Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
        </>
      )}
      {read?.kind === "ready" && (
        <>
          <h3>{t.mine.title}</h3>
          {mine.length === 0 ? <p>{t.mine.empty}</p> : (
            <ul>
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
                          aria-label={t.mine.endFor(student)} onClick={() => askToEnd(item)}>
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
              <h3>{t.substitute.title}</h3>
              <p>{t.substitute.lead}</p>
              <ul>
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
      <Dialog open={ending !== null} title={t.mine.endTitle} onClose={() => setEnding(null)} dismissible={busy === null}
        actions={<>
          <Button tone="quiet" disabled={busy !== null} onClick={() => setEnding(null)}>{t.mine.endCancel}</Button>
          <Button busy={busy !== null} onClick={() => { if (ending !== null) void end(ending); }}>{busy !== null ? t.mine.ending : t.mine.end}</Button>
        </>}>
        {ending !== null && <p>{t.mine.endBody(nameOfMentorship(ending.mentorshipId), fullName(ending.substituteName) ?? t.mine.unnamedTeacher)}</p>}
        <p>{t.mine.endAgain}</p>
      </Dialog>
      <h3>{t.propose.title}</h3>
      {mentorships.length === 0 ? <p>{t.propose.noMentorships}</p> : (
        <div data-testid="substitution-form">
          <Select label={t.propose.mentorship} value={mentorshipId} error={field.mentorship}
            options={[{ value: "", label: t.propose.mentorshipPlaceholder }, ...mentorships.map((m) => ({ value: m.mentorshipId, label: m.name }))]}
            onChange={(event) => setMentorshipId(event.target.value)} />
          <TextField label={t.propose.substitute} hint={t.propose.substituteHint} error={field.substitute} value={substituteId}
            autoComplete="off" spellCheck={false} onChange={(event) => setSubstituteId(event.target.value)} />
          <TextField label={t.propose.from} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <TextField label={t.propose.to} type="date" value={to} error={field.period} onChange={(event) => setTo(event.target.value)} />
          <p><Button tone="secondary" busy={busy === "propose"} disabled={busy !== null && busy !== "propose"} onClick={() => void propose()}>
            {busy === "propose" ? t.propose.sending : t.propose.button}
          </Button></p>
        </div>
      )}
      {note !== null && (note.tone === "alert" ? <p ref={focus.ref} tabIndex={-1} role="alert">{note.text}</p> : <p ref={focus.ref} tabIndex={-1} role="status">{note.text}</p>)}
    </Card>
  );
}
