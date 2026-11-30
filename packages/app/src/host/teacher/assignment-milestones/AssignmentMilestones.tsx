"use client";

// The milestones on the assignment's edit page: read with teacher.assignment-milestones.get, the whole list saved
// with .put. Add, edit, move up or down and remove change the list on screen only; "Spremi međurokove" sends it.
// A mentoring assignment answers 404 and shows nothing (mentoring has its own plan).
import { Button, DataTable, DatePicker, Dialog, parseHrDate, TextArea, TextField, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/shell/nav";

import { useHost } from "../../context";
import { assignmentMilestonesMessages as t } from "./messages.hr";
import {
  checkLine, checkList, dayOf, draftsOf, dueText, instantOf, MAX_DESCRIPTION, MAX_TITLE, move, sameList,
  type Draft, type DraftError, type Window,
} from "./model";
import { readMilestones, writeMilestones, type Call, type MilestonesRead } from "./port";

type Note = { tone: "status" | "alert"; text: string };
type Edit = { draft: Draft; isNew: boolean };

const dateLabels = {
  field: t.dateLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

export default function AssignmentMilestones({ assignmentId, opensAt, dueAt, client }: {
  assignmentId: string; opensAt: string; dueAt: string; client?: Call;
}) {
  const { base } = useHost();
  const call = useMemo(() => client ?? createApi(), [client]);
  const window = useMemo<Window>(() => ({ opensAt, dueAt }), [opensAt, dueAt]);
  const [read, setRead] = useState<MilestonesRead | null>(null);
  const [saved, setSaved] = useState<readonly Draft[]>([]);
  const [drafts, setDrafts] = useState<readonly Draft[]>([]);
  const [errors, setErrors] = useState<ReadonlyMap<string, DraftError>>(new Map());
  const [listError, setListError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const counter = useRef(0);
  const alive = useRef(true);
  const here = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async (keep?: Note) => {
    setRead(null);
    const answer = await readMilestones(call, assignmentId);
    if (!alive.current) return;
    if (answer.kind === "signedOut") goToSignIn(appHref(base, here));
    if (answer.kind === "ready") {
      const list = draftsOf(answer.milestones);
      setSaved(list); setDrafts(list);
    }
    setErrors(new Map()); setListError(null); setNote(keep ?? null);
    setRead(answer);
  }, [call, assignmentId, base, here]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (busy) return;
    const found = checkList(drafts, window);
    if (!found.ok) {
      setErrors(found.lines);
      setListError(found.list === "tooMany" ? t.tooMany : null);
      setNote({ tone: "alert", text: t.listProblem });
      return;
    }
    setErrors(new Map()); setListError(null); setNote(null);
    setBusy(true);
    const outcome = await writeMilestones(call, assignmentId, found.body);
    if (!alive.current) return;
    setBusy(false);
    if (outcome.kind === "saved") {
      const list = draftsOf(outcome.milestones);
      setSaved(list); setDrafts(list); setNote({ tone: "status", text: t.saved });
      return;
    }
    if (outcome.kind === "signedOut") return goToSignIn(appHref(base, here));
    // The server holds a stage that was already submitted: show its list, never leave the line looking removed.
    if (outcome.kind === "conflict") return void load({ tone: "alert", text: t.conflict });
    if (outcome.kind === "gone") return void load();
    setNote({ tone: "alert", text: outcome.kind === "invalid" ? t.invalid(outcome.code) : t.failed });
  }

  const change = (next: readonly Draft[]) => { setDrafts(next); setNote(null); setErrors(new Map()); setListError(null); };

  if (read === null) return <p role="status" className="meta">{t.loading}</p>;
  if (read.kind === "none") return null;
  if (read.kind !== "ready") {
    return (
      <section className="card" aria-labelledby="assignment-milestones-h">
        <h2 id="assignment-milestones-h">{t.heading}</h2>
        <p role="alert">{read.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
        <Button type="button" tone="secondary" onClick={() => void load()}>{t.retry}</Button>
      </section>
    );
  }

  const columns: DataTableColumn<Draft>[] = [
    {
      id: "title", header: t.columns.title, rowHeader: true,
      cell: (d) => <>{d.title}{errors.has(d.key) && <p role="alert">{t.lineErrors[errors.get(d.key)!]}</p>}</>,
    },
    { id: "description", header: t.columns.description, cell: (d) => (d.description.trim() === "" ? t.noDescription : d.description) },
    { id: "due", header: t.columns.due, cell: (d) => { const at = instantOf(d, window); return at === null ? "" : dueText(at); } },
    {
      id: "actions", header: t.columns.actions,
      cell: (d) => {
        const i = drafts.findIndex((x) => x.key === d.key);
        return (
          <>
            <Button type="button" tone="quiet" disabled={busy} onClick={() => setEditing({ draft: d, isNew: false })}>{t.edit(d.title)}</Button>
            <Button type="button" tone="quiet" disabled={busy || i === 0} onClick={() => change(move(drafts, i, -1))}>{t.up(d.title)}</Button>
            <Button type="button" tone="quiet" disabled={busy || i === drafts.length - 1} onClick={() => change(move(drafts, i, 1))}>{t.down(d.title)}</Button>
            <Button type="button" tone="quiet" disabled={busy} onClick={() => change(drafts.filter((x) => x.key !== d.key))}>{t.remove(d.title)}</Button>
          </>
        );
      },
    },
  ];
  const dirty = !sameList(drafts, saved);

  return (
    <section className="card" aria-labelledby="assignment-milestones-h">
      <h2 id="assignment-milestones-h">{t.heading}</h2>
      <p className="meta">{t.explain}</p>
      <DataTable caption={t.caption} columns={columns} rows={drafts} rowKey={(d) => d.key} empty={t.empty} />
      {listError !== null && <p role="alert">{listError}</p>}
      {dirty && <p className="meta">{t.unsaved}</p>}
      {note !== null && <p role={note.tone === "alert" ? "alert" : "status"} className="note">{note.text}</p>}
      <Button type="button" tone="secondary" disabled={busy} onClick={() => {
        counter.current += 1;
        setEditing({ draft: { key: `new-${counter.current}`, id: null, title: "", description: "", day: "", dueAt: null }, isNew: true });
      }}>{t.add}</Button>
      <Button type="button" onClick={() => void save()} busy={busy} disabled={!dirty && !busy}>{busy ? t.saving : t.save}</Button>
      {editing !== null && <LineDialog key={editing.draft.key} edit={editing} window={window} onClose={() => setEditing(null)}
        onApply={(d) => {
          change(editing.isNew ? [...drafts, d] : drafts.map((x) => (x.key === d.key ? d : x)));
          setEditing(null);
        }} />}
    </section>
  );
}

function LineDialog({ edit, window, onClose, onApply }: { edit: Edit; window: Window; onClose: () => void; onApply: (d: Draft) => void }) {
  const [title, setTitle] = useState(edit.draft.title);
  const [description, setDescription] = useState(edit.draft.description);
  const [day, setDay] = useState(edit.draft.day);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const today = dayOf(new Date().toISOString());
  const min = dayOf(window.opensAt);
  const max = dayOf(window.dueAt);

  const apply = () => {
    // The picker keeps the last valid day when the typed text is not a date; the text on screen must be the day used.
    const shown = field.current?.querySelector<HTMLInputElement>('input[type="text"]')?.value.trim() ?? "";
    if (shown !== "" && parseHrDate(shown) !== day) { setError(t.invalidDate); return; }
    const next: Draft = { ...edit.draft, title, description, day };
    const { error: fault } = checkLine(next, window, null);
    if (fault !== null) { setError(t.lineErrors[fault]); return; }
    onApply(next);
  };

  return (
    <Dialog open title={edit.isNew ? t.addTitle : t.editTitle} onClose={onClose} error={error ?? undefined}
      actions={<>
        <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
        <Button onClick={apply}>{t.apply}</Button>
      </>}>
      <TextField label={t.titleLabel} value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} />
      <TextArea label={t.descriptionLabel} value={description} maxLength={MAX_DESCRIPTION} onChange={(e) => setDescription(e.target.value)} />
      <p className="meta">{t.window(dueText(window.opensAt), dueText(window.dueAt))}</p>
      <div ref={field}><DatePicker value={day} onChange={setDay} labels={dateLabels} min={min} max={max} today={day === "" ? (today < min ? min : today > max ? max : today) : today} /></div>
    </Dialog>
  );
}
