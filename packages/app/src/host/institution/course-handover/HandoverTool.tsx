"use client";

import { Button, Dialog, LinkArrow, Select } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useStepUp } from "../../auth/StepUp";
import styles from "../InstitutionPanels.module.css";
import { RowAction } from "../RowAction";
import { ToolRow } from "../ToolRow";
import type { InstitutionCourse } from "../reads";
import { displayName } from "../views";
import { handoverCandidates, handOverCourse, readInstitutionTeachers, type HandoverOutcome, type InstitutionTeacher } from "./handover";
import own from "./HandoverTool.module.css";
import { handoverMessages as t } from "./messages.hr";

type Refused = Extract<HandoverOutcome, { kind: "refused" }>;
type Props = {
  readonly course: InstitutionCourse;
  /** The academic year on the screen: after a 409 the course is read again from it. */
  readonly year: string;
  readonly unnamed: string;
  /** The panel says the outcome and reads the courses again. */
  readonly onSettled: (change: { ok: boolean; text: string } | null) => void;
  readonly onEnded: () => void;
};

/** ARH-D4: hands the course over to any teacher of the institution, after a confirmation that says who loses and who gains access. */
export function HandoverTool({ course, year, unnamed, onSettled, onEnded }: Props) {
  const stepUp = useStepUp();
  const [teachers, setTeachers] = useState<readonly InstitutionTeacher[] | "loading" | "failed">("loading");
  const [chosen, setChosen] = useState("");
  const [phase, setPhase] = useState<"asking" | "working" | "unknown" | null>(null);
  const [refused, setRefused] = useState<Refused["gate"] | null>(null);
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { if (refused !== null) feedback.current?.focus(); }, [refused]);

  // Read when the handover opens, and again only after a failure: the server records every read of this list.
  const reading = useRef(false);
  const load = async () => {
    if (reading.current || Array.isArray(teachers)) return;
    reading.current = true;
    setTeachers("loading");
    const read = await readInstitutionTeachers();
    reading.current = false;
    if (read.kind === "signedOut") onEnded();
    setTeachers(read.kind === "ok" ? read.value : "failed");
  };

  const candidates = typeof teachers === "string" ? [] : handoverCandidates(course, teachers);
  const person = candidates.find((member) => member.personId === chosen);
  const name = person === undefined ? "" : displayName(person.name, unnamed);
  const line = (text: string) => text.replace("{name}", () => name).replace("{course}", () => course.name);

  const run = async () => {
    if (inFlight.current || person === undefined) return;
    inFlight.current = true;
    setRefused(null);
    setPhase("working");
    const outcome = await handOverCourse(course, year, person.personId);
    inFlight.current = false;
    if (outcome.kind === "unknown") return setPhase("unknown");
    setPhase(null);
    if (outcome.kind === "refused") return setRefused(outcome.gate);
    if (outcome.kind === "signedOut") return onEnded();
    setChosen("");
    const ok = outcome.kind === "done" || outcome.kind === "unchanged";
    onSettled({ ok, text: line(ok ? t[outcome.kind] : t.failed[outcome.kind]) });
  };
  const byCode = async () => { if (await stepUp.confirm()) await run(); };
  const leave = () => setPhase(null);

  const working = phase === "working";
  const unknown = phase === "unknown";
  const previous = course.holder === null ? null : displayName(course.holder.name, unnamed);
  return (
    <ToolRow label={`${t.heading}: ${course.name}`} heading={t.heading} toggle={t.open} toggleFor={course.name} onOpen={() => void load()}
      form={candidates.length === 0 ? (
        <p role="status">{teachers === "loading" ? t.loading : teachers === "failed" ? t.teachersUnavailable : t.none}</p>
      ) : (
        <>
          <Select label={t.label} hint={t.hint} value={chosen} placeholder={t.placeholder} disabled={working}
            options={candidates.map((member) => ({ value: member.personId, label: displayName(member.name, unnamed) }))}
            onChange={(event) => { setRefused(null); setChosen(event.target.value); }} />
          <Button disabled={working || person === undefined} onClick={() => { setRefused(null); setPhase("asking"); }}>{t.action}</Button>
        </>
      )}>
      {refused === null ? null : (
        <div ref={feedback} tabIndex={-1} className={styles.roleResult}>
          <p role="alert">{t.refused[refused]}</p>
          {refused === "code" ? <RowAction opens onClick={() => void byCode()}>{t.byCode}</RowAction> : null}
        </div>
      )}
      {stepUp.dialog}
      <Dialog roomy open={phase !== null} title={t.title} dismissible={!working} onClose={leave} initialFocus={safe}
        error={unknown ? t.failed.unknown : undefined}
        actions={unknown ? (
          <>
            <RowAction ref={safe} onClick={leave}>{t.close}</RowAction>
            <Button onClick={() => { leave(); onSettled(null); }}>{t.check}</Button>
          </>
        ) : (
          <>
            <RowAction ref={safe} disabled={working} onClick={leave}>{t.cancel}</RowAction>
            <Button busy={working} onClick={() => void run()}>{t.action}</Button>
          </>
        )}>
        <p className={own.course}>{course.name}</p>
        <div className={own.change}>
          <div className={own.previous}><p>{t.previous}</p><p>{previous ?? t.nobody}</p></div>
          <span className={own.arrow} aria-hidden="true"><LinkArrow /></span>
          <div><p>{t.label}</p><p>{name}</p></div>
        </div>
        <div>
          <div role="status">{working ? <p>{t.working}</p> : null}</div>
          {unknown ? null : (
            <>
              <ul className={own.effects}>
                {previous === null ? null : <li><strong>{previous}</strong> {t.loses}</li>}
                <li><strong>{name}</strong> {t.gains}</li>
              </ul>
              <p className={own.note}>{previous === null ? t.notifiedNew : t.notified} {t.trail}</p>
            </>
          )}
        </div>
      </Dialog>
    </ToolRow>
  );
}
