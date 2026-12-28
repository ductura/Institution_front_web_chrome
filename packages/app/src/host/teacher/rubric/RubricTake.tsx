"use client";

// "Preuzmi rubriku iz drugog zadatka": the source list comes from teacher.courses.get and the criteria from
// teacher.assignment-rubric.get. The criteria only land in the form (nothing is saved here), where they can be edited.
import { LinkArrow, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { rubricTakeHr as t } from "./messages.hr";
import { readRubric, readSources, type Call, type SourceAssignment } from "./port";
import type { Rubric } from "./rubric-model";
import styles from "./rubric.module.css";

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
  const [query, search] = useState("");
  const [preview, show] = useState<Rubric | null>(null);
  const run = useRef(0);

  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  // Unmounting cancels whatever is still pending: a late answer must not change criteria after the teacher left this section.
  useEffect(() => () => { run.current += 1; }, []);

  async function open() {
    const id = ++run.current;
    setNote(null);
    setSource(""); search(""); show(null);
    setPhase({ kind: "loading" });
    const result = await readSources(call(), exceptAssignmentId);
    if (id !== run.current) return;
    if (result.kind === "ready") setPhase({ kind: "ready", assignments: result.assignments });
    else setPhase({ kind: "error", text: result.kind === "signedOut" ? t.signedOut : result.kind === "notTeacher" ? t.notTeacher : t.unavailable });
  }

  async function take(previewOnly = false) {
    if (source === "" || busy) return;
    const id = ++run.current;
    setBusy(true);
    setNote(null);
    const result = await readRubric(call(), source);
    if (id !== run.current) return;
    setBusy(false);
    if (result.kind === "ready") {
      if (previewOnly) { show(result.rubric); return; }
      onTake(result.rubric);
      setNote(t.taken(result.rubric.length));
      setPhase({ kind: "closed" });
    } else if (result.kind === "empty") setNote(t.none);
    else setNote(result.kind === "signedOut" ? t.signedOut : result.kind === "notFound" ? t.missing : t.unavailable);
  }

  return (
    <div>
      {phase.kind === "closed" && <button type="button" className={styles.action} onClick={() => void open()}>{t.action}<LinkArrow /></button>}
      {phase.kind === "loading" && <p role="status" className="meta">{t.loading}</p>}
      {phase.kind === "error" && (
        <>
          <p role="alert">{phase.text}</p>
          <button type="button" className={styles.action} onClick={() => void open()}>{t.action}<LinkArrow /></button>
        </>
      )}
      {phase.kind === "ready" && (phase.assignments.length === 0 ? (
        <>
          <p role="status" className="meta">{t.empty}</p>
          <button type="button" className={styles.action} onClick={() => setPhase({ kind: "closed" })}>{t.cancel}</button>
        </>
      ) : (
        <>
          <TextField type="search" label="Pretraži zadatke" value={query} disabled={busy}
            onChange={(e) => { search(e.target.value); setSource(""); show(null); setNote(null); }} />
          <Select label={t.assignment} placeholder={t.choose} value={source} disabled={busy}
            onChange={(event) => { setSource(event.target.value); show(null); setNote(null); }}
            options={phase.assignments.filter(a => a.label.toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr"))).map((a) => ({ value: a.id, label: a.label }))} />
          <button type="button" className={styles.action} disabled={!source || busy} onClick={() => void take(true)}>Pregled kriterija</button>
          {preview && <ol>{preview.map(c => <li key={c.id}><details><summary>{c.title}</summary>
            {c.levels.map((level, i) => <p key={i}><strong>{level.label}</strong> {level.descriptor}</p>)}
          </details></li>)}</ol>}
          <p className="meta">{t.replaces}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={() => void take()} disabled={source === "" || busy} aria-busy={busy || undefined}>{busy ? t.taking : t.take}<LinkArrow /></button>
            <button type="button" className={styles.action} onClick={() => setPhase({ kind: "closed" })} disabled={busy}>{t.cancel}</button>
          </div>
        </>
      ))}
      {note !== null && <p role="status" className="meta">{note}</p>}
    </div>
  );
}
