"use client";

import { Button, Card, DataTable, Icon, PageFrame, StatTile, StatusMark, type DataTableColumn } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { alarmsMessages } from "../alarms/messages.hr";
import { appSwitchMessages } from "../app-switch/messages.hr";
import { ALARMS, APP_SWITCH } from "../paths";
import { APP_SWITCH_ACCOUNTS, OPERATOR_ACCOUNTS } from "../../../routes";
import { levelWord } from "../level-words.hr";
import { overallTile, partCards, partsBar, versionTile, type BoardTile } from "./board";
import BackupsCard from "./BackupsCard";
import ReleaseCard from "./ReleaseCard";
import { healthMessages as t } from "./messages.hr";
import { readSystemHealth, type HealthState, type SystemHealth } from "./read";
import styles from "./HealthPage.module.css";
import { versionWarnings, type VersionWarning } from "./versions";
import { healthRows, isDegraded, type HealthRow, type HealthTone } from "./view";

const clock = new Intl.DateTimeFormat("hr-HR", { timeStyle: "medium", timeZone: "Europe/Zagreb" });

/** The word with its mark, light blue when fine and red when not; the mark is decoration, the word carries the state. */
function Toned({ tone, children }: { tone: HealthTone; children: string }) {
  return (
    <span className={styles.tone} data-tone={tone}>
      <span className={styles.mark} aria-hidden="true">{tone === "ok" ? "✓" : "!"}</span>
      {children}
    </span>
  );
}

const columns: DataTableColumn<HealthRow>[] = [
  { id: "label", header: t.measure, cell: (row) => row.label, rowHeader: true },
  { id: "value", header: t.value, cell: (row) => (row.tone ? <Toned tone={row.tone}>{row.value}</Toned> : row.value) },
];

function Tile({ title, tile }: { title: string; tile: BoardTile }) {
  return <StatTile level={2} title={title} value={tile.value} detail={tile.detail} tone={tile.tone} state={tile.state ?? levelWord(tile.tone)} />;
}

/** The parts split by state: the bar is decoration, the legend beside it says every group in words and numbers. */
function PartsBar({ data }: { data: SystemHealth }) {
  const groups = partsBar(data);
  return (
    <div className={styles.split}>
      <div className={styles.bar} aria-hidden="true">
        {groups.map((g) => <span key={g.key} className={styles.segment} data-state={g.key} style={{ flexGrow: g.count }} />)}
      </div>
      <ul className={styles.legend} aria-label={t.board.parts}>
        {groups.map((g) => <li key={g.key}><span className={styles.swatch} data-state={g.key} aria-hidden="true" />{g.text}</li>)}
      </ul>
    </div>
  );
}

/** A version warning in its own row; a pair this application cannot work with gets "Osvježi", which loads the page again. */
function VersionRow({ warning }: { warning: VersionWarning }) {
  return (
    <div className={styles.versionRow} role="status">
      <Toned tone="bad">{t.versionWarnings[warning]}</Toned>
      {warning !== "cannotCompare" && <Button onClick={() => window.location.reload()}>{t.board.refresh}</Button>}
    </div>
  );
}

/** OP-EKRAN-STANJE: three tiles, the parts as cards with what each needs (the former topology), and every fact as a table. */
function Board({ data }: { data: SystemHealth }) {
  return (
    <>
      <div className={`${pageStyles.tiles} ${styles.tiles}`}>
        <Tile title={t.board.overall} tile={overallTile(data)} />
        <Tile title={t.board.version} tile={versionTile(data)} />
      </div>
      <PartsBar data={data} />
      {data.notReady !== null && <p role="alert" className={styles.line}><Toned tone="bad">{data.notReady === "draining" ? t.draining : t.notReady}</Toned></p>}
      {data.notReady === null && isDegraded(data) && <p role="status" className={styles.line}><Toned tone="bad">{t.states.degraded}</Toned></p>}
      {versionWarnings(data.health).map((w) => <VersionRow key={w} warning={w} />)}
      <Card title={t.board.partsTitle} level={2}>
        <ul className={styles.parts} aria-label={t.board.partsList} data-e2="health-parts">
          {partCards(data).map((part) => (
            <li key={part.id} className={styles.part} data-status={part.status}>
              <StatusMark status={part.status} />
              <p className={styles.partName}>{part.label}</p>
              <p className={styles.partState}>{part.word}</p>
              <p className={styles.partNeeds}>{part.needs}</p>
            </li>
          ))}
        </ul>
        <details className={styles.data}>
          <summary>
            <Icon name="chevronDown" size={16} aria-hidden="true" className={styles.dataIcon} />
            {t.board.data}
          </summary>
          <DataTable caption={t.table} columns={columns} rows={healthRows(data)} rowKey={(row) => row.id} empty={t.unavailable} />
        </details>
      </Card>
    </>
  );
}

/** F4-PM2-R16, OP-EKRAN-STANJE: the state of the system for the operator. States: loading, error with a retry, not ready, the facts. */
export default function HealthPage() {
  const { role, base, accounts = [] } = useHost();
  const canSwitch = APP_SWITCH_ACCOUNTS.some((kind) => accounts.includes(kind));
  const [view, setView] = useState<HealthState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  useEffect(() => {
    let active = true;
    void readSystemHealth().then((result) => { if (active) { setView(result); setCheckedAt(new Date()); } });
    return () => { active = false; };
  }, [attempt]);
  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="health">
      <PageFrame title={t.title} lede={t.lead}>
        {OPERATOR_ACCOUNTS.some((kind) => accounts.includes(kind)) && <p className={styles.line}><a href={appHref(base, ALARMS)} data-e2="health-alarms-link">{alarmsMessages.fromHealth}</a></p>}
        {view.kind === "loading" && <Card title={t.serviceTitle} level={2} busy />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.serviceTitle} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            <Board data={view.data} />
            <ReleaseCard ownRetry={false} />
            <BackupsCard ownRetry={false} />
            <div className={styles.actions}>
              <Button tone="secondary" onClick={retry}>{t.board.recheck}</Button>
              {checkedAt && <p className={styles.checked}>{t.board.checkedAt(clock.format(checkedAt))}</p>}
            </div>
          </>
        )}
        {/* OPER-PREKIDAC: the switch of the whole app is the operator's alone. The link follows the account kinds the
            page itself admits (APP_SWITCH_ACCOUNTS), not the shell role: an operator who also teaches has role "teacher". */}
        {canSwitch && <p><a href={appHref(base, APP_SWITCH)} data-e2="app-switch-link">{appSwitchMessages.healthLink}</a></p>}
      </PageFrame>
    </section>
  );
}
