"use client";

import { Button, CalmGroup, CalmRow, CalmRows, Dialog } from "@ductura/ui";
import { useEffect, useState } from "react";

import { settingName, valueName } from "../../setting-names";
import { SettingRow, type RowNote } from "../../setting-rows/SettingRow";
import rowStyles from "../../setting-rows/setting-rows.module.css";
import { defaultsMessages as t } from "./messages.defaults.hr";
import { readUserDefaults, saveUserDefault, type DefaultValue, type FacultyRow, type SaveDefaultResult, type UserDefaultRow, type UserDefaultsRead } from "./user-defaults";

/** E-mail notifications are held back until the pilot is over, the same as on the operator's settings. */
const isHeld = (row: UserDefaultRow): boolean => row.key.startsWith("notifications.email");

const noteOf = (result: SaveDefaultResult): RowNote =>
  result.kind === "saved" ? { tone: "ok", text: result.changed ? t.saved : t.unchanged } : { tone: "bad", text: t.problems[result.kind] };

/** One rule of the faculty: a choice from the catalogue's list, or back to the inherited value. */
function FacultyField({ row, onSaved }: { row: FacultyRow; onSaved: () => void }) {
  const [choice, setChoice] = useState(String(row.effective));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<RowNote | null>(null);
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
  return (
    <SettingRow settingKey={row.key} meta={source} wide fixed={row.lockedAbove} busy={busy} busyText={t.faculty.saving} note={note}
      reset={!row.lockedAbove && row.value !== null ? { label: t.faculty.reset, onPress: () => void save(null) } : undefined}
      save={!row.lockedAbove && choice !== String(row.effective) ? { label: t.faculty.save, onPress: () => void save(choice) } : undefined}
      control={(props) => (
        <select {...props} value={choice} disabled={busy || row.lockedAbove} onChange={(event) => { setChoice(event.currentTarget.value); setNote(null); }}>
          {(row.options ?? []).map((value) => <option key={value} value={value}>{valueName(row.key, value)}</option>)}
        </select>
      )} />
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
  const [note, setNote] = useState<(RowNote & { key: string }) | null>(null);
  const run = async (row: UserDefaultRow) => {
    setSaving(true);
    setProblem(undefined);
    const result = await saveUserDefault(row, row.locked ? null : row.builtIn, !row.locked);
    setSaving(false);
    if (result.kind !== "saved") { setProblem(t.problems[result.kind]); return; }
    setAsked(null);
    setNote({ ...noteOf(result), key: row.key });
    onSaved();
  };
  return (
    <>
      <p className="note">{rows.length === 0 ? t.users.empty : t.users.lead}</p>
      <CalmRows dense label={t.users.title}>
        {rows.map((row) => {
          const name = settingName(row.key);
          return (
            <CalmRow key={row.key} className={`${rowStyles.setting} ${rowStyles.beside}`} marks={{ "data-setting": row.key }}
              title={<span className={rowStyles.name}>{name}</span>}
              meta={(row.locked ? t.users.locked : t.users.open)(valueName(row.key, row.builtIn))}
              actions={
                <Button tone="quiet" size="small" aria-label={row.locked ? t.users.unlockOf(name) : t.users.lockOf(name)}
                  onClick={() => { setNote(null); setProblem(undefined); setAsked(row); }}>{row.locked ? t.users.unlock : t.users.lock}</Button>
              }
              details={note?.key === row.key ? <div className={rowStyles.line}><p role="status">{note.text}</p></div> : undefined} />
          );
        })}
      </CalmRows>
      {asked !== null && (
        <Dialog open title={(asked.locked ? t.users.dialogUnlock : t.users.dialogLock)(settingName(asked.key))} dismissible={!saving} error={problem}
          onClose={() => setAsked(null)}
          actions={<>
            <Button tone="secondary" disabled={saving} onClick={() => setAsked(null)}>{t.users.cancel}</Button>
            <Button busy={saving} onClick={() => void run(asked)}>{saving ? t.users.saving : asked.locked ? t.users.confirmUnlock : t.users.confirmLock}</Button>
          </>}>
          <p>{asked.locked ? t.users.warnUnlock : t.users.warnLock(valueName(asked.key, asked.builtIn))}</p>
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
      <div className={rowStyles.dense}>
        <p className="note">{t.lead}</p>
        {state === null ? <p className="note" role="status">{t.loading}</p> : <p className="note" role="alert">{t[state.kind]}</p>}
        {state?.kind === "unavailable" && <Button tone="secondary" size="small" onClick={() => { setState(null); reload(); }}>{t.retry}</Button>}
      </div>
    );
  }
  const rows = state.rows.filter((row) => !isHeld(row));
  return (
    <div className={rowStyles.dense}>
      <p className="note">{t.lead}</p>
      <CalmGroup heading={t.faculty.title} count={state.faculty.length} headingLevel={2}>
        <p className="note">{state.faculty.length === 0 ? t.faculty.empty : t.faculty.lead}</p>
        <CalmRows dense label={t.faculty.title}>
          {state.faculty.map((row) => <FacultyField key={row.key} row={row} onSaved={reload} />)}
        </CalmRows>
      </CalmGroup>
      <CalmGroup heading={t.users.title} count={rows.length} headingLevel={2}>
        <UserSettings rows={rows} onSaved={reload} />
      </CalmGroup>
    </div>
  );
}
