"use client";

import { Button, CalmGroup, CalmRows, LinkArrow, PageFrame } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState, type ReactNode } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { SECURITY_KEY } from "../paths";
import { groupName, valueName } from "../../setting-names";
import { SettingRow, type RowNote } from "../../setting-rows/SettingRow";
import rowStyles from "../../setting-rows/setting-rows.module.css";
import { operatorSettingsMessages as t } from "./messages.hr";
import { INSTITUTION_LEVEL, NETWORK_LEVEL, OWN_LEVEL, readSettings, saveSetting, type LevelRead, type NetworkWrite, type SaveResult, type SettingBound, type SettingsData, type SettingsState, type SettingValue, type ShownLevel } from "./read";
import { grouped, networkRows, parseInteger, readAgain, rowsOf, shownRows, withSaved, type SettingRow as Row } from "./view";

const fill = (text: string, row: Pick<Row, "min" | "max">) =>
  text.replace("{min}", String(row.min ?? "")).replace("{max}", String(row.max ?? ""));

const NETWORK_LEAD: Record<NetworkWrite, string> = { yes: t.networkLead, no: t.networkReadOnly, unknown: t.networkUnknown };

const shown = (value: SettingValue): string => (value === null ? "" : String(value));

function noteOf(result: SaveResult): RowNote {
  if (result.kind === "saved") return { tone: "ok", text: result.changed ? t.saved : t.unchanged };
  return { tone: "bad", text: { denied: t.saveDenied, bound: t.saveBound, invalid: t.saveInvalid, unconfirmed: t.saveUnconfirmed, unavailable: t.saveUnavailable }[result.kind] };
}

type LevelChange = {
  onSaved: (key: string, value: SettingValue, bound: SettingBound) => void;
  /** The server refused the value: over a limit the page did not know, or the right is gone. The level is read again. */
  onRefused: () => void;
};

/** One key: what holds now and its source; a change is shown as saved only after the server's answer. */
function SettingField({ level, row, readOnly, onSaved, onRefused }: { level: ShownLevel; row: Row; readOnly: boolean } & LevelChange) {
  const fixed = readOnly || row.locked;
  // Only what was typed and not saved yet; without it, or once the field is only read, the server's value shows.
  const [draft, setDraft] = useState<string | null>(null);
  const text = fixed ? shown(row.value) : draft ?? shown(row.value);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<RowNote | null>(null);

  async function save(value: SettingValue) {
    setBusy(true);
    setNote(null);
    const result = await saveSetting(level, row.key, value, row.bound);
    setBusy(false);
    setNote(noteOf(result));
    if (result.kind === "bound" || result.kind === "denied") onRefused();
    if (result.kind !== "saved") return;
    setDraft(null);
    onSaved(row.key, value, row.bound);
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

  const changed = row.kind === "integer" && !fixed && text.trim() !== shown(row.value);

  return (
    <SettingRow settingKey={row.key} meta={hint} wide={row.kind === "enum"} fixed={fixed} busy={busy} busyText={t.saving} note={note}
      reset={!fixed && row.source === "own" ? { label: level === INSTITUTION_LEVEL ? t.resetInherited : t.reset, onPress: () => void save(null) } : undefined}
      save={changed ? { label: t.save, onPress: submitInteger } : undefined}
      control={(props) => {
        if (row.kind === "boolean") {
          return <input {...props} type="checkbox" checked={row.value === true} disabled={busy || fixed} onChange={(event) => void save(event.currentTarget.checked)} />;
        }
        if (row.kind === "integer") {
          return <input {...props} type="text" inputMode="numeric" autoComplete="off" value={text} readOnly={fixed || busy} onChange={(event) => { setDraft(event.currentTarget.value); setNote(null); }} />;
        }
        return (
          <select {...props} value={String(row.value)} disabled={busy || fixed} onChange={(event) => void save(event.currentTarget.value)}>
            {row.options.map((value) => <option key={value} value={value}>{valueName(row.key, value)}</option>)}
          </select>
        );
      }} />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <CalmGroup heading={title} headingLevel={2} foldable={false}>{children}</CalmGroup>;
}

function LevelSection({ title, lead, empty = t.levelEmpty, level, read, readOnly = false, byGroup = false, catalogue, onSaved, onRefused }: {
  title: string; lead: string; empty?: string; level: ShownLevel; read: LevelRead; readOnly?: boolean; byGroup?: boolean;
  catalogue: Parameters<typeof rowsOf>[0];
} & LevelChange) {
  if (read.kind !== "ready") {
    return <Section title={title}><p className="note" role="alert">{read.kind === "denied" ? t.levelDenied : t.levelUnavailable}</p></Section>;
  }
  const all = shownRows(rowsOf(catalogue, level, read.data));
  // The institution's other keys have their own screen; here it sets only what narrows the network level.
  const rows = level === INSTITUTION_LEVEL ? networkRows(all) : all;
  if (rows.length === 0) return <Section title={title}><p className="note">{empty}</p></Section>;
  const list = (members: readonly Row[], label: string) => (
    <CalmRows dense label={label}>
      {members.map((row) => <SettingField key={row.key} level={level} row={row} readOnly={readOnly} onSaved={onSaved} onRefused={onRefused} />)}
    </CalmRows>
  );
  return (
    <Section title={title}>
      <p className="note" data-appearance-element={"settings-" + level.replaceAll("_", "-")}>{lead}</p>
      {byGroup
        ? grouped(rows).map(({ group, rows: members }, index) => (
          <CalmGroup key={group ?? ""} heading={groupName(group)} count={members.length} open={index === 0}>
            {list(members, groupName(group))}
          </CalmGroup>
        ))
        : list(rows, title)}
    </Section>
  );
}

/**
 * MI-POSTAVKE, ARH-S5: the settings in one place: the caller's own (personal level), the security key and the
 * network and security level, which only the application administrator changes; everyone else reads it. The
 * institution's administrator sets network keys at the institution's level, those the catalogue allows there and
 * within the higher level's bound. The IP rules (manage_ip_rules) have no route of the contract, so their section
 * says so and offers nothing. No cards: sections, foldable groups and rows, as on the teacher's pages.
 */
export default function SettingsPage() {
  const { role, base, accounts = [] } = useHost();
  const forInstitution = role === "admin" || accounts.includes("institution_admin");
  const [view, setView] = useState<SettingsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readSettings(undefined, forInstitution).then((result) => { if (active) setView((before) => readAgain(before, result)); });
    return () => { active = false; };
  }, [attempt, forInstitution]);
  const reload = () => setAttempt((n) => n + 1);
  const change = (part: "own" | "institution" | "network"): LevelChange => ({
    onSaved: (key, value, bound) => {
      setView((now) => {
        const level = now.kind === "ready" ? now.data[part] : null;
        if (now.kind !== "ready" || level === null) return now;
        const data: SettingsData = { ...now.data, [part]: withSaved(level, key, value, bound) };
        return { kind: "ready", data };
      });
      reload();
    },
    onRefused: reload,
  });

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-settings">
      <PageFrame title={t.title} lede={t.lead}>
        <div className={rowStyles.dense}>
          {view.kind === "loading" && <Section title={t.ownTitle}><p className="note" role="status">{t.loading}</p></Section>}
          {view.kind === "unavailable" && (
            <>
              <p className="note" role="alert">{t.unavailable}</p>
              <Button tone="secondary" size="small" onClick={() => { setView({ kind: "loading" }); reload(); }}>{t.retry}</Button>
            </>
          )}
          {view.kind === "ready" && (
            <>
              <LevelSection byGroup title={t.ownTitle} lead={t.ownLead} level={OWN_LEVEL} read={view.data.own} catalogue={view.data.catalogue} {...change("own")} />
              {view.data.institution !== null && (
                <LevelSection title={t.institutionTitle} lead={t.institutionLead} empty={t.institutionEmpty} level={INSTITUTION_LEVEL} read={view.data.institution} catalogue={view.data.catalogue} {...change("institution")} />
              )}
              <LevelSection title={t.networkTitle} lead={NETWORK_LEAD[view.data.networkWrite]} level={NETWORK_LEVEL} read={view.data.network} readOnly={view.data.networkWrite !== "yes"} catalogue={view.data.catalogue} {...change("network")} />
            </>
          )}
          <Section title={t.keyTitle}>
            <p className="note">{t.keyBody}</p>
            <p><a data-appearance-element="security-key-settings" className={rowStyles.link} href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>
          </Section>
          <Section title={t.ipTitle}>
            <p className="note">{t.ipBody}</p>
          </Section>
        </div>
      </PageFrame>
    </section>
  );
}
