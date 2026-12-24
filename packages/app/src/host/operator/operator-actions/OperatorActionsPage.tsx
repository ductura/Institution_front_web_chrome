"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { Button, Card, DataTable, PageFrame, Select, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { kindOptions } from "../kind-names";
import { operatorActionsMessages as t } from "./messages.hr";
import { readOperatorActions, type OperatorActionEntry, type OperatorActionsState } from "./read";
import { filterRows, isFiltering, NO_FILTER, pageOf, rowsOf, type OperatorActionFilter, type OperatorActionRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const columns: DataTableColumn<OperatorActionRow>[] = [
  { id: "at", sortValue: (row) => row.at, header: t.when, cell: (row) => <time dateTime={row.at}>{date.format(new Date(row.at))}</time>, rowHeader: true },
  { id: "action", sortValue: (row) => row.action, header: t.action, cell: (row) => row.action },
  { id: "outcome", sortValue: (row) => row.outcome, header: t.outcome, cell: (row) => row.outcome },
  { id: "operator", sortValue: (row) => row.operator, header: t.operator, cell: (row) => row.operator },
];
const outcomeOptions = Object.entries(t.outcomes).map(([value, label]) => ({ value, label }));

/**
 * ARH-E8 (D-199): what the operator did on this institution, for its administrator, read only, from
 * institution.operator-actions-second.get through the shared client. The host opens the page to the administrator alone
 * (src/routes.ts, through the administrator's navigation); the server answers only for the session's institution.
 * States: loading, empty, error with a retry, no authority (401/403).
 */
export default function OperatorActionsPage() {
  const { role } = useHost();
  const [view, setView] = useState<OperatorActionsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useReturnState<OperatorActionFilter>("operator-actions-institution.filter", NO_FILTER);
  const [page, setPage] = useReturnState("operator-actions-institution.page", 1);
  const change = (next: Partial<OperatorActionFilter>) => { setFilter((now) => ({ ...now, ...next })); setPage(1); };
  useEffect(() => {
    let active = true;
    void readOperatorActions().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className="page" data-role={role ?? undefined} data-e2="institution-operator-actions">
      <PageFrame align="start" title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.entriesTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.entriesTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.entriesTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (view.data.entries.length === 0
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : <ActionsList entries={view.data.entries} truncated={view.data.truncated} filter={filter} page={page} onFilter={change} onReset={() => { setFilter(NO_FILTER); setPage(1); }} onPage={setPage} />)}
      </PageFrame>
    </section>
  );
}

type ListProps = {
  entries: readonly OperatorActionEntry[];
  truncated: boolean;
  filter: OperatorActionFilter;
  page: number;
  onFilter: (next: Partial<OperatorActionFilter>) => void;
  onReset: () => void;
  onPage: (page: number) => void;
};

/** Filters (action, outcome) and pages over the entries the server sent. */
function ActionsList({ entries, truncated, filter, page, onFilter, onReset, onPage }: ListProps) {
  useReturnScroll();
  const tableVisit = useTableVisit("operator-actions-institution");
  const names = useLocale().app.operatorActionKinds;
  const rows = rowsOf(entries, names);
  const matching = filterRows(rows, filter);
  const view = pageOf(matching, page, useAppearance().look === "Focus" ? 1 : undefined);
  return (
    <Card title={t.entriesTitle} level={2}>
      <div role="search" aria-label={t.filters}>
        <Select label={t.filterAction} placeholder={t.filterAll} options={kindOptions(names, rows, filter.what)} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
        <Select label={t.filterOutcome} placeholder={t.filterAll} options={outcomeOptions} value={filter.outcome} onChange={(event) => onFilter({ outcome: event.target.value })} />
        {isFiltering(filter) && <Button type="button" onClick={onReset}>{t.filterReset}</Button>}
      </div>
      {matching.length === 0
        ? <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />
        : (
          <>
            <DataTable {...tableVisit} columnPicker={{ scope: "operator-actions-institution", optional: ["outcome", "operator"] }}
              caption={t.table} columns={columns} summaryColumn="action" rows={matching} range={{ start: view.from - 1, end: view.to }} rowKey={(row) => row.id} empty="" />
            <p role="status">{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(view.total))}</p>
            {view.pages > 1 && (
              <nav className={fields.actions} aria-label={t.paging}>
                <Button type="button" disabled={view.page === 1} onClick={() => onPage(view.page - 1)}>{t.previous}</Button>
                <span>{t.pageOf.replace("{page}", String(view.page)).replace("{pages}", String(view.pages))}</span>
                <Button type="button" disabled={view.page === view.pages} onClick={() => onPage(view.page + 1)}>{t.next}</Button>
              </nav>
            )}
          </>
        )}
      {truncated && <p>{t.truncated.replace("{count}", String(entries.length))}</p>}
      <p>{t.privacy}</p>
    </Card>
  );
}
