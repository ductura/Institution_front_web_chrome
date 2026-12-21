"use client";

import { ActionRow, Button, Card, Checkbox, FieldGrid, LinkArrow, Notice, PageFrame, Select, TextField } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { SECURITY_KEY } from "../paths";
import { operatorSettingsMessages as t } from "./messages.hr";
import { INSTITUTION_LEVEL, NETWORK_LEVEL, OWN_LEVEL, readSettings, saveSetting, type LevelRead, type NetworkWrite, type SaveResult, type SettingsState, type SettingValue, type ShownLevel } from "./read";
import { labelOf, networkRows, parseInteger, rowsOf, shownRows, type SettingRow } from "./view";

type Note = { tone: "ok" | "bad"; text: string };

const fill = (text: string, row: Pick<SettingRow, "min" | "max">) =>
  text.replace("{min}", String(row.min ?? "")).replace("{max}", String(row.max ?? ""));

const NETWORK_LEAD: Record<NetworkWrite, string> = { yes: t.networkLead, no: t.networkReadOnly, unknown: t.networkUnknown };

const shown = (value: SettingValue): string =>
  value === true ? t.on : value === false ? t.off : value === null ? "" : String(value);

function noteOf(result: SaveResult): Note {
  if (result.kind === "saved") return { tone: "ok", text: result.changed ? t.saved : t.unchanged };
  return { tone: "bad", text: { denied: t.saveDenied, bound: t.saveBound, invalid: t.saveInvalid, unavailable: t.saveUnavailable }[result.kind] };
}

/** One key: what holds now and its source; a change is shown as saved only after the server's answer. */
function SettingField({ level, row, readOnly, onSaved }: { level: ShownLevel; row: SettingRow; readOnly: boolean; onSaved: () => void }) {
  const fixed = readOnly || row.locked;
  const label = labelOf(t.labels, row.key);
  const [text, setText] = useState(shown(row.value));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  // After a save the page reads the level again; the field then shows what the server now holds.
  useEffect(() => { setText(shown(row.value)); }, [row.value]);

  async function save(value: SettingValue) {
    setBusy(true);
    setNote(null);
    const result = await saveSetting(level, row.key, value, row.bound);
    setBusy(false);
    setNote(noteOf(result));
    if (result.kind === "saved") onSaved();
  }

  function submitInteger() {
    const parsed = parseInteger(row, text);
    if (!parsed.ok) {
      setNote({ tone: "bad", text: parsed.reason === "not_integer" ? t.notInteger : fill(t.outOfRange, row) });
      return;
    }
    void save(parsed.value);
  }

  const source = t.source.replace("{source}", t.sources[row.source]);
  const hint = [source, !readOnly && row.kind === "integer" && row.min !== null && row.max !== null ? fill(t.limits, row) : null, !readOnly && row.locked ? t.lockedAbove : null]
    .filter(Boolean).join(" ");

  return (
    <div data-setting={row.key}>
      {row.kind === "boolean" && (
        <Checkbox label={label} hint={hint} checked={row.value === true} disabled={busy || fixed}
          onChange={(event) => void save(event.currentTarget.checked)} />
      )}
      {row.kind === "integer" && (
        <TextField label={label} hint={hint} inputMode="numeric" value={text} busy={busy} readOnly={fixed}
          error={note?.tone === "bad" ? note.text : undefined}
          onChange={(event) => setText(event.currentTarget.value)} />
      )}
      {row.kind === "enum" && (
        <Select label={label} hint={hint} value={String(row.value)} busy={busy} disabled={fixed}
          options={row.options.map((value) => ({ value, label: value }))}
          onChange={(event) => void save(event.currentTarget.value)} />
      )}
      {!fixed && (
        <ActionRow>
          {row.kind === "integer" && <Button busy={busy} onClick={submitInteger}>{t.save}</Button>}
          {row.source === "own" && <Button tone="secondary" busy={busy} onClick={() => void save(null)}>{t.reset}</Button>}
        </ActionRow>
      )}
      {busy && <p role="status">{t.saving}</p>}
      {note !== null && !(row.kind === "integer" && note.tone === "bad") && <p role={note.tone === "ok" ? "status" : "alert"}>{note.text}</p>}
    </div>
  );
}

function LevelCard({ title, lead, empty = t.levelEmpty, level, read, readOnly = false, catalogue, onSaved }: {
  title: string; lead: string; empty?: string; level: ShownLevel; read: LevelRead; readOnly?: boolean;
  catalogue: Parameters<typeof rowsOf>[0]; onSaved: () => void;
}) {
  if (read.kind === "denied") return <Card title={title} level={2} error={t.levelDenied} />;
  if (read.kind === "unavailable") return <Card title={title} level={2} error={t.levelUnavailable} />;
  const all = shownRows(rowsOf(catalogue, level, read.data));
  // The institution's other keys have their own screen; here it sets only what narrows the network level.
  const rows = level === INSTITUTION_LEVEL ? networkRows(all) : all;
  if (rows.length === 0) return <Card title={title} level={2} empty={empty} />;
  return (
    <Card title={title} level={2}>
      <p>{lead}</p>
      <FieldGrid>
        {rows.map((row) => <SettingField key={row.key} level={level} row={row} readOnly={readOnly} onSaved={onSaved} />)}
      </FieldGrid>
    </Card>
  );
}

/**
 * MI-POSTAVKE, ARH-S5: the settings in one place: the caller's own (personal level), the security key and the
 * network and security level, which only the application administrator changes; everyone else reads it. The
 * institution's administrator sets network keys at the institution's level, those the catalogue allows there and
 * within the higher level's bound. The IP rules
 * (manage_ip_rules) have no route of the contract, so their card says so and offers nothing.
 */
export default function SettingsPage() {
  const { role, base, accounts = [] } = useHost();
  const forInstitution = role === "admin" || accounts.includes("institution_admin");
  const [view, setView] = useState<SettingsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readSettings(undefined, forInstitution).then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt, forInstitution]);
  const reload = () => setAttempt((n) => n + 1);

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-settings">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.ownTitle} level={2} busy />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); reload(); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            <LevelCard title={t.ownTitle} lead={t.ownLead} level={OWN_LEVEL} read={view.data.own} catalogue={view.data.catalogue} onSaved={reload} />
            {view.data.institution !== null && (
              <LevelCard title={t.institutionTitle} lead={t.institutionLead} empty={t.institutionEmpty} level={INSTITUTION_LEVEL} read={view.data.institution} catalogue={view.data.catalogue} onSaved={reload} />
            )}
            <LevelCard title={t.networkTitle} lead={NETWORK_LEAD[view.data.networkWrite]} level={NETWORK_LEVEL} read={view.data.network} readOnly={view.data.networkWrite !== "yes"} catalogue={view.data.catalogue} onSaved={reload} />
          </>
        )}
        <Card title={t.keyTitle} level={2}>
          <p>{t.keyBody}</p>
          <p><a href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>
        </Card>
        <Card title={t.ipTitle} level={2}>
          <p>{t.ipBody}</p>
          <Notice>{t.ipUnavailable}</Notice>
        </Card>
      </PageFrame>
    </section>
  );
}
