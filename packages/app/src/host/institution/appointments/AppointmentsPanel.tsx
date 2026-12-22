"use client";

import { Button, CalmRow, CalmRows, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import { useStepUp } from "../../auth/StepUp";
import styles from "../InstitutionPanels.module.css";
import { PlainSection } from "../Plain";
import { RowAction } from "../RowAction";
import { dateOf, displayName } from "../views";
import { changeAppointment, readAppointments, type AppointmentAction, type AppointmentOutcome, type AppointmentsRead } from "./appointments";
import { appointmentMessages as t } from "./messages.hr";
import type { FoundPerson, SearchCall } from "./people-search";
import { PersonPicker } from "./PersonPicker";
import { PersonSearch } from "./PersonSearch";
import { labelOf, type Person } from "./PickerParts";

type Step = { readonly change: AppointmentAction; readonly person: Person | null; readonly phase: "asking" | "missing" | "working" | "unknown" };
type Result = { readonly text: string; readonly ok: boolean; /** The confirmed action that waits for a code. */ readonly again?: () => void };

const fill = (text: string, key: string, value: string) => text.replace(`{${key}}`, () => value);

const lineOf = (action: AppointmentAction, name: string, outcome: Exclude<AppointmentOutcome, { kind: "unknown" }>): Result => {
  if (outcome.kind === "done") return { text: fill(t.done[action], "name", name), ok: true };
  if (outcome.kind === "unchanged") return { text: fill(t.unchanged[action], "name", name), ok: true };
  return { text: outcome.kind === "refused" ? t.refused[outcome.gate] : t.failed[outcome.kind], ok: false };
};

const officeOf = (action: AppointmentAction) => (action === "appointAdmin" ? "admin" : "network_engineer");

/** ARH-D1: who is an administrator or a network engineer of the institution, and the administrator's appointments. */
export function AppointmentsPanel({ search }: { /** TODO(ugovor): only the tests pass it, see people-search.ts. */ search?: SearchCall }) {
  const stepUp = useStepUp();
  const [state, setState] = useState<{ kind: "loading" } | AppointmentsRead>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<Step | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false);
  const ticket = useRef(0);
  const safe = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const reread = () => setAttempt((n) => n + 1);

  useEffect(() => {
    const mine = ++ticket.current;
    void readAppointments().then((read) => { if (mine === ticket.current) setState(read); });
    return () => { ticket.current += 1; };
  }, [attempt]);
  useEffect(() => { if (state.kind === "signedOut") goToSignIn(window.location.pathname); }, [state.kind]);
  useEffect(() => { if (result !== null || checking) feedback.current?.focus(); }, [result, checking]);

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
    setResult({ ...lineOf(action, labelOf(person), outcome), ...(waits ? { again: () => void run(action, person) } : {}) });
    if (outcome.kind !== "refused") reread(); // after a sign-out the read sends the person to sign in
  };
  /** After an unknown outcome: reads who holds the role now and says it. The rows stay, but no action on them until then. */
  const check = async (action: AppointmentAction, person: Person) => {
    const mine = ++ticket.current;
    setStep(null);
    setResult(null);
    setChecking(true);
    const read = await readAppointments();
    if (mine !== ticket.current) return;
    setChecking(false);
    setState(read);
    if (read.kind !== "ok") return setResult({ text: t.checked.failed, ok: false });
    const role = officeOf(action);
    const holds = read.value.some((entry) => entry.role === role && entry.personId === person.id);
    setResult({ text: fill(t.checked[holds ? "holds" : "lacks"][role], "name", labelOf(person)), ok: true });
  };
  const byCode = async (then: () => void) => { if (await stepUp.confirm()) then(); };
  const ask = (action: AppointmentAction, person: Person | null) => { setResult(null); setStep({ change: action, person, phase: "asking" }); };
  const leave = () => setStep(null);

  const working = step?.phase === "working";
  const unknown = step?.phase === "unknown";
  const copy = t.dialog[step?.change ?? "appointAdmin"];
  const office = officeOf(step?.change ?? "appointAdmin");
  const entries = state.kind === "ok" ? state.value : [];
  const holders = new Set(entries.filter((entry) => entry.role === office).map((entry) => entry.personId));
  const again = result?.again;
  const choice = {
    value: step?.person?.id ?? "",
    error: step?.phase === "missing" ? t.picker.required : undefined,
    confirmCode: stepUp.confirm,
    excluded: (user: Pick<FoundPerson, "personId" | "roles">) => holders.has(user.personId) || user.roles.includes(office),
    onPick: (person: Person | null) => setStep((now) => (now === null ? null : { ...now, person, phase: "asking" })),
  };

  let body = null;
  if (state.kind === "loading") body = <p role="status">{t.loading}</p>;
  else if (state.kind === "refused") {
    body = <div role="alert"><p>{t.refused[state.gate]}</p>{state.gate === "code" && <RowAction opens onClick={() => void byCode(reread)}>{t.byCode}</RowAction>}</div>;
  } else if (state.kind === "unavailable") {
    body = <div role="alert"><p>{t.unavailable}</p><RowAction onClick={reread}>{t.retry}</RowAction></div>;
  } else if (state.kind === "ok") {
    body = (
      <>
        {entries.length === 0 ? <p>{t.empty}</p> : (
          <CalmRows dense label={t.title}>
            {entries.map((entry) => {
              const name = displayName(entry.name, t.unnamed);
              return (
                <CalmRow key={`${entry.role}-${entry.personId}`} className={styles.person} title={name}
                  meta={<>
                    <span>{fill(t.granted, "date", dateOf(entry.grantedAt))}</span>
                    {entry.grantedBy === null ? null : <span>{fill(t.grantedBy, "name", displayName(entry.grantedBy.name, t.unnamed))}</span>}
                  </>}
                  trail={<span className={styles.role}>{t.role[entry.role]}</span>}
                  actions={entry.role === "network_engineer" ? (
                    <RowAction opens disabled={step !== null || checking} aria-label={fill(t.revokeFor, "name", name)}
                      onClick={() => ask("revokeEngineer", {
                        id: entry.personId, name, detail: fill(t.grantedDetail, "date", dateOf(entry.grantedAt)),
                      })}>{t.revoke}</RowAction>
                  ) : undefined} />
              );
            })}
          </CalmRows>
        )}
        <p>{t.adminNote}</p>
        <div className={styles.appoint}>
          <RowAction opens disabled={checking} onClick={() => ask("appointAdmin", null)}>{t.appointAdmin}</RowAction>
          <RowAction opens disabled={checking} onClick={() => ask("appointEngineer", null)}>{t.appointEngineer}</RowAction>
        </div>
      </>
    );
  }
  return (
    <PlainSection title={t.title}>
      <p>{t.lead}</p>
      {result === null && !checking ? null : (
        <div ref={feedback} tabIndex={-1} className={styles.roleResult}>
          {checking ? <p role="status">{t.checking}</p> : null}
          {result === null ? null : <p role={result.ok ? "status" : "alert"}>{result.text}</p>}
          {again === undefined ? null : <RowAction opens onClick={() => void byCode(again)}>{t.byCode}</RowAction>}
        </div>
      )}
      {body}
      {stepUp.dialog}
      <Dialog open={step !== null} title={copy.title} dismissible={!working} onClose={leave} initialFocus={safe}
        error={unknown ? t.failed.unknown : undefined}
        actions={unknown ? (
          <>
            <RowAction ref={safe} onClick={leave}>{t.close}</RowAction>
            <Button onClick={() => { if (step?.person) void check(step.change, step.person); }}>{t.check}</Button>
          </>
        ) : (
          <>
            <RowAction ref={safe} disabled={working} onClick={leave}>{t.cancel}</RowAction>
            <Button busy={working} onClick={() => {
              if (step === null) return;
              if (step.person === null) setStep({ ...step, phase: "missing" });
              else void run(step.change, step.person);
            }}>{step === null || step.change === "revokeEngineer" ? t.revoke : t[step.change]}</Button>
          </>
        )}>
        {step !== null && step.change !== "revokeEngineer" && (step.phase === "asking" || step.phase === "missing") ? (
          search === undefined ? <PersonPicker {...choice} /> : <PersonSearch call={search} {...choice} />
        ) : step?.person ? <p>{t.person}: <strong>{labelOf(step.person)}</strong></p> : null}
        <div>
          <div role="status">{working ? <p>{t.working}</p> : null}</div>
          {unknown ? null : <p>{copy.note}</p>}
        </div>
      </Dialog>
    </PlainSection>
  );
}
