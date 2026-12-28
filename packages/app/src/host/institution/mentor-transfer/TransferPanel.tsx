"use client";

import { Button, Dialog, Select } from "@ductura/ui";
import { useRef, useState } from "react";

import { appHref } from "@/components/index";

import { BASE } from "../../../bases";
import styles from "../InstitutionPanels.module.css";
import { PlainSection } from "../Plain";
import { RowAction } from "../RowAction";
import { dateOf, displayName } from "../views";
import { mentorTransferMessages } from "./messages.hr";
import { openCount, readTransferPreview, transferMentorships, type PendingTransfer, type TransferOutcome } from "./transfer";

const t = mentorTransferMessages.transfer;
const fill = (text: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, String(value)), text);

export type TransferCandidate = { readonly personId: string; readonly name: { readonly givenName: string; readonly familyName: string } | null };
type Step = { kind: "idle" } | { kind: "asking" } | { kind: "working" } | { kind: "done"; line: string; ok: boolean; unknown: boolean };

const lineOf = (outcome: TransferOutcome): { line: string; ok: boolean } => {
  const o = t.outcome;
  switch (outcome.kind) {
    case "moved": return { line: fill(o.moved, { mentorships: outcome.mentorships, committees: outcome.committees }), ok: true };
    case "nothing": return { line: o.nothing, ok: true };
    case "signedOut": return { line: o.signedOut, ok: false };
    case "forbidden": return { line: o.forbidden, ok: false };
    case "notFound": return { line: o.notFound, ok: false };
    case "invalid": return { line: o.invalid, ok: false };
    case "unknown": return { line: o.unknown, ok: false };
  }
};

/**
 * What is left to transfer after a role was revoked: open mentorships and committee seats go to one chosen teacher
 * (mentorship.transfer.post); the courses are listed with a link to /ustanova/kolegiji, where each one is handed over (ARH-D4).
 * Nothing is shown as moved before the server says so; afterwards the remainder is read again.
 */
export function TransferPanel({ fromId, fromName, initial, candidates }: {
  fromId: string; fromName: string; initial: PendingTransfer; candidates: readonly TransferCandidate[];
}) {
  const [pending, setPending] = useState(initial);
  const [picked, setPicked] = useState("");
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const options = candidates.filter((c) => c.personId !== fromId);
  const target = options.find((c) => c.personId === picked);
  const movable = pending.mentorships.length + pending.committees.length;

  const send = async () => {
    if (inFlight.current || target === undefined) return;
    inFlight.current = true;
    setStep({ kind: "working" });
    const outcome = await transferMentorships(fromId, target.personId);
    let { line, ok } = lineOf(outcome);
    if (outcome.kind === "moved" || outcome.kind === "nothing") {
      // The server's answer is the proof; the remainder is read again and a failed read is said, not guessed.
      const again = await readTransferPreview(fromId);
      if (again.kind === "ok") {
        setPending(again.value);
        line += ` ${again.value.mentorships.length + again.value.committees.length === 0 ? t.outcome.done : fill(t.outcome.remaining, {
          mentorships: again.value.mentorships.length, committees: again.value.committees.length, courses: again.value.courses.length })}`;
      } else line += ` ${t.outcome.stateUnknown}`;
    }
    inFlight.current = false;
    setStep({ kind: "done", line, ok, unknown: outcome.kind === "unknown" });
  };
  const check = async () => {
    const again = await readTransferPreview(fromId);
    if (again.kind === "ok") setPending(again.value);
    setStep({ kind: "idle" });
  };

  const asking = step.kind === "asking" || step.kind === "working";
  const unknown = step.kind === "done" && step.unknown;
  return (
    <PlainSection title={t.title}>
      <p>{fill(t.lead, { name: fromName })}</p>
      {pending.mentorships.length > 0 && (
        <section data-appearance-element="transfer-mentorships" data-appearance-block="transfer-mentorships" className={styles.duties} aria-label={t.mentorships}>
          <h3>{t.mentorships}</h3>
          <ul>{pending.mentorships.map((m) => (
            <li key={m.mentorshipId}>{fill(t.mentorshipLine, { type: t.workTypes[m.workType], date: dateOf(m.startedAt) })}</li>
          ))}</ul>
        </section>
      )}
      {pending.committees.length > 0 && (
        <section data-appearance-element="transfer-committees" data-appearance-block="transfer-committees" className={styles.duties} aria-label={t.committees}>
          <h3>{t.committees}</h3>
          <ul>{pending.committees.map((c) => <li key={`${c.documentId}:${c.role}`}>{t.committeeLine[c.role]}</li>)}</ul>
        </section>
      )}
      {pending.courses.length > 0 && (
        <section data-appearance-element="transfer-courses" data-appearance-block="transfer-courses" className={styles.duties} aria-label={t.courses}>
          <h3>{t.courses}</h3>
          <ul>{pending.courses.map((c) => (
            <li key={c.courseId}>{fill(t.courseLine, { name: c.name, year: c.academicYear.replace("/", ". / "), role: c.holder ? t.holderRole : t.teamRole })}</li>
          ))}</ul>
          <p>{t.coursesElsewhere} <a href={appHref(BASE, "/ustanova/kolegiji")}>{t.coursesLink}</a></p>
        </section>
      )}
      {openCount(pending) === 0 && <p>{t.outcome.done}</p>}
      {movable > 0 && (options.length === 0 ? <p>{t.noCandidates}</p> : (
        <div className={styles.takeover}>
          <Select label={t.pick} value={picked} placeholder={t.pickPlaceholder} disabled={asking}
            options={options.map((c) => ({ value: c.personId, label: displayName(c.name, "—") }))}
            onChange={(event) => setPicked(event.target.value)} />
          <RowAction opens disabled={picked === "" || asking} onClick={() => setStep({ kind: "asking" })}>{t.action}</RowAction>
        </div>
      ))}
      {step.kind === "done" && !unknown && (
        <div role={step.ok ? "status" : "alert"}>{step.line}</div>
      )}
      <Dialog open={asking || unknown} title={t.dialog.title} dismissible={step.kind !== "working"} initialFocus={safe}
        onClose={() => setStep({ kind: "idle" })}
        error={step.kind === "done" && unknown ? step.line : undefined}
        actions={unknown ? (
          <>
            <Button onClick={() => void check()}>{t.check}</Button>
            <RowAction ref={safe} onClick={() => setStep({ kind: "idle" })}>{t.dialog.cancel}</RowAction>
          </>
        ) : (
          <>
            <Button busy={step.kind === "working"} onClick={() => void send()}>{t.dialog.confirm}</Button>
            <RowAction ref={safe} disabled={step.kind === "working"} onClick={() => setStep({ kind: "idle" })}>{t.dialog.cancel}</RowAction>
          </>
        )}>
        {unknown ? null : <p>{fill(t.dialog.body, { from: fromName, to: target ? displayName(target.name, "—") : "" })}</p>}
        <div role="status">{step.kind === "working" ? <p>{t.dialog.working}</p> : null}</div>
      </Dialog>
    </PlainSection>
  );
}
