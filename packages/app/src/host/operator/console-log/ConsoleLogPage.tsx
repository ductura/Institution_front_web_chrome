"use client";

import { Button, Card, DataTable, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { consoleLogMessages as t } from "./messages.hr";
import { readConsoleLog, type ConsoleLogPage as Loaded, type ConsoleLogState } from "./read";
import { defaultDays, filterRows, isFiltering, NO_FILTER, periodOf, rowsOf, type ConsoleFilter, type ConsoleRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const columns: DataTableColumn<ConsoleRow>[] = [
  { id: "at", header: t.when, cell: (row) => <time dateTime={row.at}>{date.format(new Date(row.at))}</time>, rowHeader: true },
  { id: "action", header: t.action, cell: (row) => row.action },
  { id: "actor", header: t.actor, cell: (row) => row.actor },
  { id: "subject", header: t.subject, cell: (row) => row.subject },
];
const actionOptions = Object.entries(t.actions).map(([value, label]) => ({ value, label }));
const subjectOptions = Object.entries(t.subjects).filter(([value]) => value !== "none").map(([value, label]) => ({ value, label }));

type Days = { from: string; to: string };

/**
 * KONZ-PRIKAZ-WEB: the operator console's log of actions, read only, from ops.action-log.get through the shared
 * client. The period is read from the server; the person, the kind and the subject filter the rows loaded so far.
 * Nothing is counted or ranked per person. States: loading, empty, error with a retry, no authority (401/403).
 */
export default function ConsoleLogPage() {
  const { role } = useHost();
  const [days, setDays] = useState<Days>(() => defaultDays(new Date()));
  const [applied, setApplied] = useState<Days>(days);
  const [view, setView] = useState<ConsoleLogState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<ConsoleFilter>(NO_FILTER);
  const [moreFailed, setMoreFailed] = useState(false);
  const period = periodOf(applied.from, applied.to, new Date());
  const typed = periodOf(days.from, days.to, new Date());

  useEffect(() => {
    let active = true;
    const wanted = periodOf(applied.from, applied.to, new Date());
    if (wanted === null) { setView({ kind: "unavailable" }); return; }
    void readConsoleLog({ period: wanted }).then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [applied, attempt]);

  async function older(current: Loaded) {
    if (current.next === null || period === null) return;
    setMoreFailed(false);
    const result = await readConsoleLog({ period, after: current.next });
    if (result.kind !== "ready") { setMoreFailed(true); return; }
    setView({ kind: "ready", data: { entries: [...current.entries, ...result.data.entries], next: result.data.next } });
  }

  const apply = () => { if (typed === null) return; setView({ kind: "loading" }); setMoreFailed(false); setApplied(days); };
  const periodForm = (
    <div role="group" aria-label={t.periodGroup} onKeyDown={(event) => { if (event.key === "Enter") apply(); }}>
      <TextField type="date" label={t.filterFrom} value={days.from} onChange={(event) => setDays((now) => ({ ...now, from: event.target.value }))} />
      <TextField type="date" label={t.filterTo} value={days.to} error={typed === null ? t.periodInvalid : undefined} onChange={(event) => setDays((now) => ({ ...now, to: event.target.value }))} />
      <Button type="button" tone="secondary" disabled={typed === null} onClick={apply}>{t.apply}</Button>
    </div>
  );

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="console-log">
      <PageFrame title={t.title} lede={t.lead}>
        {periodForm}
        {view.kind === "loading" && <Card title={t.entriesTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.entriesTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.entriesTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && view.data.entries.length === 0 && <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />}
        {view.kind === "ready" && view.data.entries.length > 0 && (
          <LogList page={view.data} filter={filter} onFilter={(next) => setFilter((now) => ({ ...now, ...next }))} onReset={() => setFilter(NO_FILTER)} moreFailed={moreFailed} onOlder={() => void older(view.data)} />
        )}
      </PageFrame>
    </section>
  );
}

function LogList({ page, filter, onFilter, onReset, moreFailed, onOlder }: {
  page: Loaded; filter: ConsoleFilter; onFilter: (next: Partial<ConsoleFilter>) => void; onReset: () => void; moreFailed: boolean; onOlder: () => void;
}) {
  const matching = filterRows(rowsOf(page.entries), filter);
  const partial = page.next !== null;
  return (
    <Card title={t.entriesTitle} level={2}>
      <div role="search" aria-label={t.filters}>
        <TextField label={t.filterPerson} hint={t.filterPersonHint} value={filter.person} onChange={(event) => onFilter({ person: event.target.value })} />
        <Select label={t.filterAction} placeholder={t.filterAll} options={actionOptions} value={filter.action} onChange={(event) => onFilter({ action: event.target.value })} />
        <Select label={t.filterSubject} placeholder={t.filterAll} options={subjectOptions} value={filter.subject} onChange={(event) => onFilter({ subject: event.target.value })} />
        {isFiltering(filter) && <Button type="button" onClick={onReset}>{t.filterReset}</Button>}
      </div>
      {matching.length === 0
        ? <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />
        : <DataTable caption={t.table} columns={columns} rows={matching} rowKey={(row) => String(row.id)} empty="" />}
      {partial && <p>{t.partNote}</p>}
      {moreFailed && <p role="alert">{t.moreFailed}</p>}
      {partial && <Button tone="secondary" onClick={onOlder}>{t.more}</Button>}
      <p>{t.privacy}</p>
    </Card>
  );
}
