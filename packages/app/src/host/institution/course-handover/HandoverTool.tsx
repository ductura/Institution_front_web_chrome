"use client";

import { Button, Dialog, KeyValueList, Select } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useStepUp } from "../../auth/StepUp";
import styles from "../InstitutionPanels.module.css";
import { ToolRow } from "../ToolRow";
import type { InstitutionCourse, TeacherRoles } from "../reads";
import { displayName } from "../views";
import { handoverCandidates, handOverCourse, type HandoverOutcome } from "./handover";
import { handoverMessages as t } from "./messages.hr";

type Refused = Extract<HandoverOutcome, { kind: "refused" }>;
type Props = {
  readonly course: InstitutionCourse;
  /** null when the read of the teachers failed. */
  readonly teachers: TeacherRoles["confirmed"] | null;
  readonly unnamed: string;
  /** The panel says the outcome and reads the courses again. */
  readonly onSettled: (change: { ok: boolean; text: string } | null) => void;
  readonly onEnded: () => void;
};

/** ARH-D4: hands the course over to a teacher of its team, after a confirmation that says whose membership ends. */
export function HandoverTool({ course, teachers, unnamed, onSettled, onEnded }: Props) {
  const stepUp = useStepUp();
  const [chosen, setChosen] = useState("");
  const [phase, setPhase] = useState<"asking" | "working" | "unknown" | null>(null);
  const [refused, setRefused] = useState<Refused["gate"] | null>(null);
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => { if (refused !== null) feedback.current?.focus(); }, [refused]);

  const candidates = teachers === null ? [] : handoverCandidates(course, teachers);
  const person = candidates.find((member) => member.personId === chosen);
  const name = person === undefined ? "" : displayName(person.name, unnamed);
  const line = (text: string) => text.replace("{name}", () => name).replace("{course}", () => course.name);

  const run = async () => {
    if (inFlight.current || person === undefined) return;
    inFlight.current = true;
    setRefused(null);
    setPhase("working");
    const outcome = await handOverCourse(course.courseId, person.personId);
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
  const points = [...(course.holder === null ? [t.points.noHolder] : [t.points.ends, t.points.mentorships]), t.points.students, t.points.trail];
  return (
    <ToolRow label={`${t.heading}: ${course.name}`} heading={t.heading} toggle={t.open} toggleFor={course.name}
      note={teachers === null ? <p>{t.teachersUnavailable}</p> : candidates.length === 0 ? <p>{t.none}</p> : null}
      form={candidates.length === 0 ? null : (
        <>
          <Select label={t.label} hint={t.hint} value={chosen} placeholder={t.placeholder} disabled={working}
            options={candidates.map((member) => ({ value: member.personId, label: displayName(member.name, unnamed) }))}
            onChange={(event) => { setRefused(null); setChosen(event.target.value); }} />
          <Button tone="secondary" disabled={working || person === undefined} onClick={() => { setRefused(null); setPhase("asking"); }}>{t.action}</Button>
        </>
      )}>
      {refused === null ? null : (
        <div ref={feedback} tabIndex={-1} className={styles.roleResult}>
          <p role="alert">{t.refused[refused]}</p>
          {refused === "code" ? <Button tone="secondary" onClick={() => void byCode()}>{t.byCode}</Button> : null}
        </div>
      )}
      {stepUp.dialog}
      <Dialog open={phase !== null} title={t.title} dismissible={!working} onClose={leave} initialFocus={safe}
        error={unknown ? t.failed.unknown : undefined}
        actions={unknown ? (
          <>
            <Button onClick={() => { leave(); onSettled(null); }}>{t.check}</Button>
            <Button ref={safe} tone="secondary" onClick={leave}>{t.close}</Button>
          </>
        ) : (
          <>
            <Button busy={working} onClick={() => void run()}>{t.action}</Button>
            <Button ref={safe} tone="secondary" busy={working} onClick={leave}>{t.cancel}</Button>
          </>
        )}>
        <KeyValueList items={[
          { id: "course", label: t.course, value: course.name },
          ...(course.holder === null ? [] : [{ id: "previous", label: t.previous, value: displayName(course.holder.name, unnamed) }]),
          { id: "next", label: t.label, value: name },
        ]} />
        <div role="status">{working ? <p>{t.working}</p> : null}</div>
        {unknown ? null : <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>}
      </Dialog>
    </ToolRow>
  );
}
