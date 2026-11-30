"use client";

// "Preuzmi rubriku iz drugog zadatka": the source list comes from teacher.courses.get and the criteria from
// teacher.assignment-rubric.get. The criteria only land in the form (nothing is saved here), where they can be edited.
import { Button, Select } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { rubricTakeHr as t } from "./messages.hr";
import { readRubric, readSources, type Call, type SourceAssignment } from "./port";
import type { Rubric } from "./rubric-model";

type Phase =
  | { kind: "closed" }
  | { kind: "loading" }
  | { kind: "ready"; assignments: SourceAssignment[] }
  | { kind: "error"; text: string };

export function RubricTake({ call, exceptAssignmentId, onTake, onBusyChange }: {
  call: () => Call; exceptAssignmentId?: string; onTake: (rubric: Rubric) => void;
  /** True while the source rubric is being read, so the caller can hold back saving until the form has its final criteria. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "closed" });
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const run = useRef(0);

  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  // Unmounting cancels whatever is still pending: a late answer must not change criteria after the teacher left this section.
  useEffect(() => () => { run.current += 1; }, []);

  async function open() {
    const id = ++run.current;
    setNote(null);
    setSource("");
    setPhase({ kind: "loading" });
    const result = await readSources(call(), exceptAssignmentId);
    if (id !== run.current) return;
    if (result.kind === "ready") setPhase({ kind: "ready", assignments: result.assignments });
    else setPhase({ kind: "error", text: result.kind === "signedOut" ? t.signedOut : result.kind === "notTeacher" ? t.notTeacher : t.unavailable });
  }

  async function take() {
    if (source === "" || busy) return;
    const id = ++run.current;
    setBusy(true);
    setNote(null);
    const result = await readRubric(call(), source);
    if (id !== run.current) return;
    setBusy(false);
    if (result.kind === "ready") {
      onTake(result.rubric);
      setNote(t.taken(result.rubric.length));
      setPhase({ kind: "closed" });
    } else if (result.kind === "empty") setNote(t.none);
    else setNote(result.kind === "signedOut" ? t.signedOut : result.kind === "notFound" ? t.missing : t.unavailable);
  }

  return (
    <div>
      {phase.kind === "closed" && <Button type="button" tone="secondary" onClick={() => void open()}>{t.action}</Button>}
      {phase.kind === "loading" && <p role="status" className="meta">{t.loading}</p>}
      {phase.kind === "error" && (
        <>
          <p role="alert">{phase.text}</p>
          <Button type="button" tone="secondary" onClick={() => void open()}>{t.action}</Button>
        </>
      )}
      {phase.kind === "ready" && (phase.assignments.length === 0 ? (
        <>
          <p role="status" className="meta">{t.empty}</p>
          <Button type="button" tone="quiet" onClick={() => setPhase({ kind: "closed" })}>{t.cancel}</Button>
        </>
      ) : (
        <>
          <Select label={t.assignment} placeholder={t.choose} value={source} disabled={busy}
            onChange={(event) => { setSource(event.target.value); setNote(null); }}
            options={phase.assignments.map((a) => ({ value: a.id, label: a.label }))} />
          <p className="meta">{t.replaces}</p>
          <Button type="button" onClick={() => void take()} disabled={source === ""} busy={busy}>{busy ? t.taking : t.take}</Button>
          <Button type="button" tone="quiet" onClick={() => setPhase({ kind: "closed" })} disabled={busy}>{t.cancel}</Button>
        </>
      ))}
      {note !== null && <p role="status" className="meta">{note}</p>}
    </div>
  );
}
