"use client";

import { Button, CalmGroup, CalmRow, CalmRows, Dialog } from "@ductura/ui";
import { useEffect, useState } from "react";

import { RowAction } from "../RowAction";
import { isHeld } from "../../operator/settings/view";
import { settingName, valueName } from "../../setting-names";
import { SettingRow, type RowNote } from "../../setting-rows/SettingRow";
import rowStyles from "../../setting-rows/setting-rows.module.css";
import { defaultsMessages as t } from "./messages.defaults.hr";
import { readOnlyDefault, readAgain, readUserDefaults, saveUserDefault, withSavedDefault, type DefaultValue, type FacultyRow, type SaveDefaultResult, type UserDefaultRow, type UserDefaultsRead } from "./user-defaults";

type Change = { onSaved: (key: string, value: DefaultValue | null, locked: boolean) => void; onRefused: () => void };

/** A value inside a sentence starts in lower case; the name of a time zone is a city and keeps its capital. */
const inSentence = (row: UserDefaultRow): string => {
  const name = valueName(row.key, row.builtIn);
  return row.key === "locale.time_zone" ? name : name.charAt(0).toLocaleLowerCase("hr") + name.slice(1);
};

const noteOf = (result: SaveDefaultResult): RowNote =>
  result.kind === "saved" ? { tone: "ok", text: result.changed ? t.saved : t.unchanged } : { tone: "bad", text: t.problems[result.kind] };

/** One rule of the faculty: a choice from the catalogue's list, or back to the inherited value. */
function FacultyField({ row, onSaved, onRefused }: { row: FacultyRow } & Change) {
  // Only an unsaved choice is kept here; a field that became locked shows the server's value.
  const [draft, setDraft] = useState<string | null>(null);
  const choice = row.lockedAbove ? String(row.effective) : draft ?? String(row.effective);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<RowNote | null>(null);
  const save = async (value: DefaultValue | null) => {
    setBusy(true);
    setNote(null);
    const locked = value !== null && row.locked;
    const result = await saveUserDefault(row, value, locked);
    setBusy(false);
    setNote(noteOf(result));
    if (result.kind === "bound" || result.kind === "denied") onRefused();
    if (result.kind !== "saved") return;
    setDraft(null);
    onSaved(row.key, value, locked);
  };
  const source = row.lockedAbove ? t.faculty.lockedAbove : row.value === null ? t.faculty.inherited : t.faculty.own;
  const meta = !row.lockedAbove && readOnlyDefault(row.key, row.effective) ? `${source} ${t.faculty.readOnlyStyle}` : source;
  return (
    <SettingRow settingKey={row.key} meta={meta} wide="names" fixed={row.lockedAbove} busy={busy} busyText={t.faculty.saving} note={note}
      reset={!row.lockedAbove && row.value !== null ? { label: t.faculty.reset, onPress: () => void save(null) } : undefined}
      save={!row.lockedAbove && choice !== String(row.effective) ? { label: t.faculty.save, onPress: () => void save(choice) } : undefined}
      control={(props) => (
        <select {...props} value={choice} disabled={busy || row.lockedAbove} onChange={(event) => { setDraft(event.currentTarget.value); setNote(null); }}>
          {readOnlyDefault(row.key, choice) && <option disabled value={choice}>{valueName(row.key, choice)}</option>}
          {(row.options ?? []).map((value) => <option key={value} value={value}>{valueName(row.key, value)}</option>)}
        </select>
      )} />
  );
}

/**
 * The users' own settings. The server takes only the locked catalogue default here (POST-SRV-USTANOVA-ZADANO), and a
 * lock deletes what the users chose, so the change is sent only after the dialog says so.
 */
function UserSettings({ rows, onSaved, onRefused }: { rows: readonly UserDefaultRow[] } & Change) {
  const [asked, setAsked] = useState<UserDefaultRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [note, setNote] = useState<(RowNote & { key: string }) | null>(null);
  const run = async (row: UserDefaultRow) => {
    setSaving(true);
    setProblem(undefined);
    const value = row.locked ? null : row.builtIn;
    const result = await saveUserDefault(row, value, !row.locked);
    setSaving(false);
    if (result.kind === "bound" || result.kind === "denied") onRefused();
    if (result.kind !== "saved") { setProblem(t.problems[result.kind]); return; }
    setAsked(null);
    setNote({ ...noteOf(result), key: row.key });
    onSaved(row.key, value, !row.locked);
  };
  return (
    <>
      <p className="note">{rows.length === 0 ? t.users.empty : t.users.lead}</p>
      <CalmRows dense label={t.users.title}>
        {rows.map((row) => {
          const name = settingName(row.key, "institution");
          return (
            <CalmRow key={row.key} className={rowStyles.setting ?? ""} marks={{ "data-setting": row.key }}
              title={<span className={rowStyles.name}>{name}</span>}
              meta={(row.locked ? t.users.locked : t.users.open)(inSentence(row))}
              actions={
                <RowAction aria-label={row.locked ? t.users.unlockOf(name) : t.users.lockOf(name)}
                  onClick={() => { setNote(null); setProblem(undefined); setAsked(row); }}>{row.locked ? t.users.unlock : t.users.lock}</RowAction>
              }
              details={note?.key === row.key ? <div className={rowStyles.line}><p role="status">{note.text}</p></div> : undefined} />
          );
        })}
      </CalmRows>
      {asked !== null && (
        <Dialog open title={(asked.locked ? t.users.dialogUnlock : t.users.dialogLock)(settingName(asked.key, "institution"))} dismissible={!saving} error={problem}
          onClose={() => setAsked(null)}
          actions={<>
            <RowAction disabled={saving} onClick={() => setAsked(null)}>{t.users.cancel}</RowAction>
            <Button busy={saving} onClick={() => void run(asked)}>{saving ? t.users.saving : asked.locked ? t.users.confirmUnlock : t.users.confirmLock}</Button>
          </>}>
          <p>{asked.locked ? t.users.warnUnlock : t.users.warnLock(inSentence(asked))}</p>
        </Dialog>
      )}
    </>
  );
}

/** ARH-E5: the institution level of the settings (D-298), read and saved through the one settings contract. */
export default function DefaultsPage() {
  const [state, setState] = useState<UserDefaultsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A read after a save keeps the shown rows, so the outcome of the save and any unsaved choice stay in place.
  const reload = () => setAttempt((n) => n + 1);
  const change: Change = {
    onSaved: (key, value, locked) => { setState((now) => withSavedDefault(now, key, value, locked)); reload(); },
    onRefused: reload,
  };
  useEffect(() => {
    let live = true;
    void readUserDefaults().then((next) => { if (live) setState((before) => readAgain(before, next)); });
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
  // A lock on a key nothing reads yet would delete what the users chose and change nothing (the operator's page hides the same ones).
  const rows = state.rows.filter((row) => !isHeld(row.key));
  return (
    <div className={rowStyles.dense}>
      <p className="note">{t.lead}</p>
      <CalmGroup heading={t.faculty.title} count={state.faculty.length} headingLevel={2}>
        <p className="note">{state.faculty.length === 0 ? t.faculty.empty : t.faculty.lead}</p>
        <CalmRows dense label={t.faculty.title}>
          {state.faculty.map((row) => <FacultyField key={row.key} row={row} {...change} />)}
        </CalmRows>
      </CalmGroup>
      <CalmGroup heading={t.users.title} count={rows.length} headingLevel={2}>
        <UserSettings rows={rows} {...change} />
      </CalmGroup>
    </div>
  );
}
