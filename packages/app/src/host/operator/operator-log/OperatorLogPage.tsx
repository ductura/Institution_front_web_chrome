"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { Button, Card, DataTable, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { OTHER_KIND } from "../kind-names";
import pageStyles from "../operator-page.module.css";
import { operatorLogMessages as t } from "./messages.hr";
import { defaultPeriod, periodProblem, readOperatorLog, type OperatorLogPage as Page, type OperatorLogState, type Period } from "./read";
import { filterRows, institutionOptions, isFiltering, NO_FILTER, pageOf, rowsOf, type LogFilter, type LogRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const columns: DataTableColumn<LogRow>[] = [
  { id: "at", sortValue: (row) => row.at, header: t.when, cell: (row) => <time dateTime={row.at}>{date.format(new Date(row.at))}</time>, rowHeader: true },
  { id: "action", sortValue: (row) => row.action, header: t.action, cell: (row) => row.action },
  { id: "actor", sortValue: (row) => row.actor, header: t.actor, cell: (row) => row.actor },
  { id: "subject", sortValue: (row) => row.subject, header: t.subject, cell: (row) => row.subject },
];
const actionOptions = Object.entries(t.actions).map(([value, label]) => ({ value, label }));
const subjectOptions = Object.entries(t.subjects).map(([value, label]) => ({ value, label }));
const problemText = { missing: t.periodMissing, order: t.periodOrder, long: t.periodLong } as const;

type ListProps = { page: Page; filter: LogFilter; at: number; moreFailed: boolean; loadingOlder: boolean; onFilter: (next: Partial<LogFilter>) => void; onReset: () => void; onAt: (page: number) => void; onOlder: () => void };

/** Filters (institution, action, subject, person; ARH-E8 folded in the console log's) and pages over the entries loaded so far. */
function LogList({ page, filter, at, moreFailed, loadingOlder, onFilter, onReset, onAt, onOlder }: ListProps) {
  useReturnScroll();
  const tableVisit = useTableVisit("operator-actions");
  const rows = rowsOf(page.entries);
  const matching = filterRows(rows, filter);
  const view = pageOf(matching, at, useAppearance().look === "Focus" ? 1 : undefined);
  return (
    <Card title={t.entriesTitle} level={2}>
      <div role="search" aria-label={t.filters}>
        <Select label={t.filterInstitution} placeholder={t.filterAll} options={institutionOptions(rows)} value={filter.institution} onChange={(event) => onFilter({ institution: event.target.value })} />
        <Select label={t.filterAction} placeholder={t.filterAll} options={actionOptions.filter(({ value }) => value !== OTHER_KIND || value === filter.what || rows.some((row) => row.actionKey === OTHER_KIND))} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
        <Select label={t.filterSubject} placeholder={t.filterAll} options={subjectOptions} value={filter.subject} onChange={(event) => onFilter({ subject: event.target.value })} />
        <TextField label={t.filterPerson} hint={t.filterPersonHint} value={filter.person} onChange={(event) => onFilter({ person: event.currentTarget.value })} />
        {isFiltering(filter) && <Button type="button" onClick={onReset}>{t.filterReset}</Button>}
      </div>
      {matching.length === 0
        ? <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />
        : (
          <>
            <DataTable {...tableVisit} columnPicker={{ scope: "operator-actions", optional: ["actor", "subject"] }}
              caption={t.table} columns={columns} summaryColumn="action" rows={matching} range={{ start: view.from - 1, end: view.to }} rowKey={(row) => row.id} empty="" />
            <p role="status">{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(view.total))}</p>
            {view.pages > 1 && (
              <nav className={fields.actions} aria-label={t.paging}>
                <Button type="button" disabled={view.page === 1} onClick={() => onAt(view.page - 1)}>{t.previous}</Button>
                <span>{t.pageOf.replace("{page}", String(view.page)).replace("{pages}", String(view.pages))}</span>
                <Button type="button" disabled={view.page === view.pages} onClick={() => onAt(view.page + 1)}>{t.next}</Button>
              </nav>
            )}
          </>
        )}
      {page.next !== null && <p>{t.partNote}</p>}
      {moreFailed && <p role="alert">{t.moreFailed}</p>}
      {page.next !== null && <Button type="button" disabled={loadingOlder} onClick={onOlder}>{t.more}</Button>}
      <p>{t.privacy}</p>
    </Card>
  );
}

/**
 * NF-O-DNEVNIK-WEB: the log of the system's actions for the operator, read only, from ops.action-log.get through
 * the shared client. The period goes to the server; the institution and the action filter the loaded entries.
 * States: loading, empty, error with a retry, no authority (401/403).
 */
export default function OperatorLogPage() {
  const { role } = useHost();
  const [period, setPeriod] = useReturnState<Period>("operator.period", () => defaultPeriod());
  const [draft, setDraft] = useState<Period>(period);
  const [view, setView] = useState<OperatorLogState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useReturnState<LogFilter>("operator-actions.filter", NO_FILTER);
  const [at, setAt] = useReturnState("operator.page", 1);
  const [moreFailed, setMoreFailed] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // A read of older entries in flight: a second click (or a click before the button is disabled) starts nothing.
  const olderBusy = useRef(false);
  // Which read the page is showing: every new period or retry bumps it, so a late answer of an older one is dropped.
  const generation = useRef(0);
  const problem = periodProblem(draft);
  const change = (next: Partial<LogFilter>) => { setFilter((now) => ({ ...now, ...next })); setAt(1); };

  useEffect(() => {
    let active = true;
    generation.current += 1;
    void readOperatorLog(period).then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [period, attempt]);

  async function older(current: Page) {
    if (current.next === null || olderBusy.current) return;
    olderBusy.current = true; setLoadingOlder(true);
    setMoreFailed(false);
    const mine = generation.current;
    const result = await readOperatorLog(period, { after: current.next }).finally(() => { olderBusy.current = false; setLoadingOlder(false); });
    if (mine !== generation.current) return;
    if (result.kind === "denied") { setView({ kind: "denied" }); return; }
    if (result.kind !== "ready") { setMoreFailed(true); return; }
    setView({ kind: "ready", data: { entries: [...current.entries, ...result.data.entries], next: result.data.next } });
  }

  function apply() {
    if (problem !== null) return;
    setView({ kind: "loading" }); setFilter(NO_FILTER); setAt(1); setMoreFailed(false);
    setPeriod({ ...draft });
  }

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-log">
      <PageFrame align="start" title={t.title} lede={t.lead}>
        <Card title={t.filters} level={2}>
          <div role="group" aria-label={t.filters}>
            <TextField type="date" label={t.periodFrom} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.currentTarget.value })} />
            <TextField type="date" label={t.periodTo} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.currentTarget.value })} error={problem === null ? undefined : problemText[problem]} />
            <Button type="button" disabled={problem !== null} onClick={apply}>{t.periodApply}</Button>
          </div>
        </Card>
        {view.kind === "loading" && <Card title={t.entriesTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.entriesTitle} level={2} error={t.denied} />}
        {view.kind === "invalid" && <Card title={t.entriesTitle} level={2} error={t.periodMissing} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.entriesTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (view.data.entries.length === 0
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : <LogList page={view.data} filter={filter} at={at} moreFailed={moreFailed} loadingOlder={loadingOlder} onFilter={change} onReset={() => { setFilter(NO_FILTER); setAt(1); }} onAt={setAt} onOlder={() => void older(view.data)} />)}
      </PageFrame>
    </section>
  );
}
