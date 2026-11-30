"use client";

import { Button, DatePicker, Dialog, parseHrDate } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { notifyWorkMilestonesChanged } from "../../../../../../src/client/work-milestones-changed";
import { LoadAlert } from "../../states/States";
import { workMilestonesMessages as t } from "./messages.hr";
import { buildDue, rowsOf, todayZagreb, withDue, type Milestone, type MilestoneRow } from "./model";
import { readMilestones, saveDue, type Call, type MilestonesRead } from "./port";

const dateLabels = {
  field: t.dateLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

/**
 * The teacher's milestones on one work of a course assignment: title, description and this work's deadline,
 * and "Promijeni rok za ovaj rad" for one milestone of this work only. Renders nothing for a mentoring work or
 * when no milestone is set. Shows nothing of the student's planner (no word per day, progress or rhythm).
 */
export function WorkMilestones({ documentId, call, onSessionEnd }: { documentId: string; call: Call; onSessionEnd?: () => void }) {
  const [read, setRead] = useState<MilestonesRead | null>(null);
  const [list, setList] = useState<readonly Milestone[]>([]);
  const [editing, setEditing] = useState<MilestoneRow | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setRead(null);
    const result = await readMilestones(call, documentId);
    if (!alive.current) return;
    if (result.kind === "ready") setList(result.milestones);
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead(result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { setEditing(null); void load(); }, [load]);

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "none") return null;
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }
  const rows = rowsOf(list);
  if (rows.length === 0) return null;

  return (
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <h3>{row.title}</h3>
            {row.description !== "" && <p>{row.description}</p>}
            <p>{row.due === null ? t.notSet : t.due(row.due)}</p>
            <Button tone="quiet" aria-label={t.changeFor(row.title)} onClick={() => setEditing(row)}>{t.change}</Button>
          </li>
        ))}
      </ul>
      {editing !== null && <DueDialog key={editing.id} documentId={documentId} call={call} row={editing}
        onClose={() => setEditing(null)} onSessionEnd={onSessionEnd}
        onSaved={(milestone) => { setList((all) => withDue(all, milestone.id, milestone.dueAt)); setEditing(null); notifyWorkMilestonesChanged(documentId); }}
        onGone={() => { setEditing(null); void load(); }} />}
    </section>
  );
}

function DueDialog({ documentId, call, row, onClose, onSaved, onGone, onSessionEnd }: {
  documentId: string; call: Call; row: MilestoneRow; onClose: () => void;
  onSaved: (milestone: Milestone) => void; onGone: () => void; onSessionEnd?: () => void;
}) {
  const [day, setDay] = useState(row.dueDay);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const today = todayZagreb();

  const submit = async () => {
    if (sending.current) return;
    // The picker keeps the last valid day when the typed text is not a date; the text on screen must be the day sent.
    const shown = field.current?.querySelector<HTMLInputElement>('input[type="text"]')?.value.trim() ?? "";
    if (shown !== "" && parseHrDate(shown) !== day) { setError(t.invalidDate); return; }
    const built = buildDue(day, today);
    if (!built.ok) { setError(t.errors[built.error]); return; }
    sending.current = true;
    setBusy(true);
    setError(null);
    const result = await saveDue(call, documentId, row.id, built.dueAt);
    sending.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (result.kind === "saved") return onSaved(result.milestone);
    if (result.kind === "signedOut") onSessionEnd?.();
    if (result.kind === "gone") return onGone();
    setError(t.errors[result.kind]);
  };

  return (
    <Dialog open title={t.dialogTitle(row.title)} onClose={onClose} dismissible={!busy} error={error ?? undefined}
      actions={<>
        <Button tone="quiet" onClick={onClose} disabled={busy}>{t.cancel}</Button>
        <Button onClick={() => void submit()} busy={busy}>{busy ? t.saving : t.save}</Button>
      </>}>
      <p>{t.explain}</p>
      <div ref={field}><DatePicker value={day} onChange={setDay} labels={dateLabels} min={today} today={today} /></div>
    </Dialog>
  );
}
