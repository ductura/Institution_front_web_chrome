"use client";

import { ActionRow, Button, Card, DataTable, Dialog, Select, Tag, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { defaultsMessages as t } from "./messages.defaults.hr";
import { readUserDefaults, saveUserDefault, type DefaultValue, type FacultyRow, type SaveDefaultResult, type UserDefaultRow, type UserDefaultsRead } from "./user-defaults";

/** E-mail notifications are held back until the pilot is over, the same as on the operator's settings. */
const isHeld = (row: UserDefaultRow): boolean => row.key.startsWith("notifications.email");

const labelOf = (key: string): string => t.labels[key] ?? key;
const textOf = (key: string, value: DefaultValue): string =>
  typeof value === "boolean" ? (value ? t.on : t.off) : t.values[key]?.[String(value)] ?? String(value);

type Note = { ok: boolean; text: string };
const noteOf = (result: SaveDefaultResult): Note =>
  result.kind === "saved" ? { ok: true, text: result.changed ? t.saved : t.unchanged } : { ok: false, text: t.problems[result.kind] };

function Outcome({ note }: { note: Note | null }) {
  return note === null ? null : <p role={note.ok ? "status" : "alert"}>{note.text}</p>;
}

/** One rule of the faculty: a choice from the catalogue's list, or back to the inherited value. */
function FacultyField({ row, onSaved }: { row: FacultyRow; onSaved: () => void }) {
  const [choice, setChoice] = useState(String(row.effective));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => { setChoice(String(row.effective)); }, [row.effective]);
  const save = async (value: DefaultValue | null) => {
    setBusy(true);
    setNote(null);
    const result = await saveUserDefault(row, value, value !== null && row.locked);
    setBusy(false);
    setNote(noteOf(result));
    if (result.kind === "saved") onSaved();
  };
  const source = row.lockedAbove ? t.faculty.lockedAbove : row.value === null ? t.faculty.inherited : t.faculty.own;
  const hint = t.hints[row.key];
  return (
    <div data-setting={row.key}>
      <Select label={labelOf(row.key)} hint={hint === undefined ? source : `${source} ${hint}`} value={choice} disabled={busy || row.lockedAbove}
        options={(row.options ?? []).map((value) => ({ value, label: textOf(row.key, value) }))}
        onChange={(event) => { setChoice(event.target.value); setNote(null); }} />
      {!row.lockedAbove && (
        <ActionRow>
          <Button tone="secondary" busy={busy} disabled={choice === String(row.effective)} onClick={() => void save(choice)}>{busy ? t.faculty.saving : t.faculty.save}</Button>
          {row.value !== null && <Button tone="secondary" disabled={busy} onClick={() => void save(null)}>{t.faculty.reset}</Button>}
        </ActionRow>
      )}
      <Outcome note={note} />
    </div>
  );
}

/**
 * The users' own settings. The server takes only the locked catalogue default here (POST-SRV-USTANOVA-ZADANO), and a
 * lock deletes what the users chose, so the change is sent only after the dialog says so.
 */
function UserSettings({ rows, onSaved }: { rows: readonly UserDefaultRow[]; onSaved: () => void }) {
  const [asked, setAsked] = useState<UserDefaultRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [note, setNote] = useState<Note | null>(null);
  const run = async (row: UserDefaultRow) => {
    setSaving(true);
    setProblem(undefined);
    const result = await saveUserDefault(row, row.locked ? null : row.builtIn, !row.locked);
    setSaving(false);
    if (result.kind !== "saved") { setProblem(t.problems[result.kind]); return; }
    setAsked(null);
    setNote(noteOf(result));
    onSaved();
  };
  const columns: DataTableColumn<UserDefaultRow>[] = [
    { id: "setting", header: t.users.colSetting, cell: (row) => labelOf(row.key), rowHeader: true },
    { id: "default", header: t.users.colDefault, cell: (row) => textOf(row.key, row.builtIn) },
    { id: "state", header: t.users.colState, cell: (row) => <Tag>{row.locked ? t.users.locked : t.users.open}</Tag> },
    { id: "action", header: t.users.colAction, cell: (row) => (
      <Button tone="secondary" aria-label={row.locked ? t.users.unlockOf(labelOf(row.key)) : t.users.lockOf(labelOf(row.key))}
        onClick={() => { setNote(null); setProblem(undefined); setAsked(row); }}>{row.locked ? t.users.unlock : t.users.lock}</Button>
    ) },
  ];
  return (
    <>
      <p>{t.users.lead}</p>
      <DataTable caption={t.users.title} columns={columns} rows={rows} rowKey={(row) => row.key} empty={t.users.empty} />
      <Outcome note={note} />
      {asked !== null && (
        <Dialog open title={(asked.locked ? t.users.dialogUnlock : t.users.dialogLock)(labelOf(asked.key))} dismissible={!saving} error={problem}
          onClose={() => setAsked(null)}
          actions={<>
            <Button tone="secondary" disabled={saving} onClick={() => setAsked(null)}>{t.users.cancel}</Button>
            <Button busy={saving} onClick={() => void run(asked)}>{saving ? t.users.saving : asked.locked ? t.users.confirmUnlock : t.users.confirmLock}</Button>
          </>}>
          <p>{asked.locked ? t.users.warnUnlock : t.users.warnLock(textOf(asked.key, asked.builtIn))}</p>
        </Dialog>
      )}
    </>
  );
}

/** ARH-E5: the institution level of the settings (D-298), read and saved through the one settings contract. */
export default function DefaultsPage() {
  const [state, setState] = useState<UserDefaultsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A read after a save keeps the shown rows until the answer, so the outcome of the save stays in place.
  const reload = () => setAttempt((n) => n + 1);
  useEffect(() => {
    let live = true;
    void readUserDefaults().then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, [attempt]);
  if (state?.kind !== "ready") {
    return (
      <>
        <p>{t.lead}</p>
        <Card level={2} title={t.faculty.title} busy={state === null} error={state === null ? undefined : t[state.kind]}>
          {state === null && <p role="status">{t.loading}</p>}
          {state?.kind === "unavailable" && <ActionRow><Button tone="secondary" onClick={() => { setState(null); reload(); }}>{t.retry}</Button></ActionRow>}
        </Card>
      </>
    );
  }
  const rows = state.rows.filter((row) => !isHeld(row));
  return (
    <>
      <p>{t.lead}</p>
      <Card level={2} title={t.faculty.title} empty={state.faculty.length === 0 ? t.faculty.empty : undefined}>
        <p>{t.faculty.lead}</p>
        {state.faculty.map((row) => <FacultyField key={row.key} row={row} onSaved={reload} />)}
      </Card>
      <Card level={2} title={t.users.title}>
        <UserSettings rows={rows} onSaved={reload} />
      </Card>
    </>
  );
}
