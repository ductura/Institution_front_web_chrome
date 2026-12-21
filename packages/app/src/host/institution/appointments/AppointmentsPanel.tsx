"use client";

import { Button, CalmRow, CalmRows, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import { useStepUp } from "../../auth/StepUp";
import { useRegion } from "../../settings/region/use-region";
import styles from "../InstitutionPanels.module.css";
import { PlainSection } from "../Plain";
import { displayName } from "../views";
import { changeAppointment, readAppointments, type AppointmentAction, type AppointmentOutcome, type AppointmentsRead } from "./appointments";
import { appointmentMessages as t } from "./messages.hr";
import { PersonPicker, type Person } from "./PersonPicker";

type Step = { readonly change: AppointmentAction; readonly person: Person | null; readonly phase: "asking" | "missing" | "working" | "unknown" };
type Result = { readonly text: string; readonly ok: boolean; /** The confirmed action that waits for a code. */ readonly again?: () => void };

const fill = (text: string, key: string, value: string) => text.replace(`{${key}}`, () => value);

const lineOf = (action: AppointmentAction, name: string, outcome: Exclude<AppointmentOutcome, { kind: "unknown" }>): Result => {
  if (outcome.kind === "done") return { text: fill(t.done[action], "name", name), ok: true };
  if (outcome.kind === "unchanged") return { text: fill(t.unchanged[action], "name", name), ok: true };
  return { text: outcome.kind === "refused" ? t.refused[outcome.gate] : t.failed[outcome.kind], ok: false };
};

/** ARH-D1: who is an administrator or a network engineer of the institution, and the administrator's appointments. */
export function AppointmentsPanel() {
  const region = useRegion("hr");
  const stepUp = useStepUp();
  const [state, setState] = useState<{ kind: "loading" } | AppointmentsRead>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const reread = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let live = true;
    void readAppointments().then((read) => { if (live) setState(read); });
    return () => { live = false; };
  }, [attempt]);
  useEffect(() => { if (state.kind === "signedOut") goToSignIn(window.location.pathname); }, [state.kind]);
  useEffect(() => { if (result !== null) feedback.current?.focus(); }, [result]);

  const run = async (action: AppointmentAction, person: Person) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setResult(null);
    setStep({ change: action, person, phase: "working" });
    const outcome = await changeAppointment(action, person.id);
    inFlight.current = false;
    if (outcome.kind === "unknown") return setStep({ change: action, person, phase: "unknown" });
    setStep(null);
    const waits = outcome.kind === "refused" && outcome.gate === "code";
    setResult({ ...lineOf(action, person.name, outcome), ...(waits ? { again: () => void run(action, person) } : {}) });
    if (outcome.kind !== "refused") reread(); // after a sign-out the read sends the person to sign in
  };
  const byCode = async (then: () => void) => { if (await stepUp.confirm()) then(); };
  const ask = (action: AppointmentAction, person: Person | null) => { setResult(null); setStep({ change: action, person, phase: "asking" }); };
  const leave = () => setStep(null);

  const working = step?.phase === "working";
  const unknown = step?.phase === "unknown";
  const copy = t.dialog[step?.change ?? "appointAdmin"];
  const office = step?.change === "appointAdmin" ? "admin" : "network_engineer";
  const entries = state.kind === "ok" ? state.value : [];
  const holders = new Set(entries.filter((entry) => entry.role === office).map((entry) => entry.personId));
  const again = result?.again;

  let body = null;
  if (state.kind === "loading") body = <p role="status">{t.loading}</p>;
  else if (state.kind === "refused") {
    body = <div role="alert"><p>{t.refused[state.gate]}</p>{state.gate === "code" && <Button tone="secondary" onClick={() => void byCode(reread)}>{t.byCode}</Button>}</div>;
  } else if (state.kind === "unavailable") {
    body = <div role="alert"><p>{t.unavailable}</p><Button tone="secondary" onClick={reread}>{t.retry}</Button></div>;
  } else if (state.kind === "ok") {
    body = (
      <>
        {entries.length === 0 ? <p>{t.empty}</p> : (
          <CalmRows dense label={t.title}>
            {entries.map((entry) => {
              const name = displayName(entry.name, t.unnamed);
              return (
                <CalmRow key={`${entry.role}-${entry.personId}`} title={name}
                  meta={<>
                    <span>{fill(t.granted, "date", region.dateTime(entry.grantedAt))}</span>
                    {entry.grantedBy === null ? null : <span>{fill(t.grantedBy, "name", displayName(entry.grantedBy.name, t.unnamed))}</span>}
                  </>}
                  trail={<span className={styles.role}>{t.role[entry.role]}</span>}
                  actions={entry.role === "network_engineer" ? (
                    <Button size="small" tone="secondary" disabled={step !== null} aria-label={fill(t.revokeFor, "name", name)}
                      onClick={() => ask("revokeEngineer", { id: entry.personId, name })}>{t.revoke}</Button>
                  ) : undefined} />
              );
            })}
          </CalmRows>
        )}
        <p>{t.adminNote}</p>
        <div className="acts">
          <Button tone="secondary" onClick={() => ask("appointAdmin", null)}>{t.appointAdmin}</Button>
          <Button tone="secondary" onClick={() => ask("appointEngineer", null)}>{t.appointEngineer}</Button>
        </div>
      </>
    );
  }
  return (
    <PlainSection title={t.title}>
      <p>{t.lead}</p>
      {result === null ? null : (
        <div ref={feedback} tabIndex={-1} className={styles.roleResult}>
          {result.ok ? <p role="status">{result.text}</p> : <p role="alert">{result.text}</p>}
          {again === undefined ? null : <Button tone="secondary" onClick={() => void byCode(again)}>{t.byCode}</Button>}
        </div>
      )}
      {body}
      {stepUp.dialog}
      <Dialog open={step !== null} title={copy.title} dismissible={!working} onClose={leave} initialFocus={safe}
        error={unknown ? t.failed.unknown : undefined}
        actions={unknown ? (
          <>
            <Button onClick={() => { leave(); reread(); }}>{t.check}</Button>
            <Button ref={safe} tone="secondary" onClick={leave}>{t.close}</Button>
          </>
        ) : (
          <>
            <Button busy={working} onClick={() => {
              if (step === null) return;
              if (step.person === null) setStep({ ...step, phase: "missing" });
              else void run(step.change, step.person);
            }}>{step === null || step.change === "revokeEngineer" ? t.revoke : t[step.change]}</Button>
            <Button ref={safe} tone="secondary" busy={working} onClick={leave}>{t.cancel}</Button>
          </>
        )}>
        {step !== null && step.change !== "revokeEngineer" && (step.phase === "asking" || step.phase === "missing") ? (
          <PersonPicker value={step.person?.id ?? ""} error={step.phase === "missing" ? t.picker.required : undefined}
            excluded={(user) => holders.has(user.personId) || user.roles.includes(office)}
            onPick={(person) => setStep((now) => (now === null ? null : { ...now, person, phase: "asking" }))} />
        ) : step?.person ? <p>{t.person}: <strong>{step.person.name}</strong></p> : null}
        <div role="status">{working ? <p>{t.working}</p> : null}</div>
        {unknown ? null : <ul>{copy.points.map((point) => <li key={point}>{point}</li>)}</ul>}
      </Dialog>
    </PlainSection>
  );
}
