"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { Button, Card, DataTable, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { useHost } from "../../context";
import { kindOptions } from "../kind-names";
import { actionLogMessages as t } from "./messages.hr";
import { readActionLog, type ActionLogState } from "./read";
import { filterRows, isFiltering, NO_FILTER, pageOf, rowsOf, type ActionFilter, type ActionRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const columns: DataTableColumn<ActionRow>[] = [
  { id: "at", sortValue: (row) => row.at, header: t.when, cell: (row) => <time dateTime={row.at}>{date.format(new Date(row.at))}</time>, rowHeader: true },
  { id: "action", sortValue: (row) => row.action, header: t.action, cell: (row) => row.action },
  { id: "actor", sortValue: (row) => row.actor, header: t.actor, cell: (row) => row.actor },
  { id: "subject", sortValue: (row) => row.subject, header: t.subject, cell: (row) => row.subject },
];

/**
 * NF-7 OA-3: the log of the administrators' and operators' actions, read only, from
 * institution.admin-actions.get through the shared client. States: loading, empty, error with a
 * retry, and "no authority" (401/403). The host lets only the operator's and the administrator's
 * accounts in; the entries carry roles and times, never a student.
 */
export default function ActionLogPage() {
  const { role } = useHost();
  const [view, setView] = useState<ActionLogState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useReturnState<ActionFilter>("institution-actions.filter", NO_FILTER);
  const [page, setPage] = useReturnState("actions.page", 1);
  const change = (next: Partial<ActionFilter>) => { setFilter((now) => ({ ...now, ...next })); setPage(1); };
  useEffect(() => {
    let active = true;
    void readActionLog().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-3">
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
          : <ActionLogList entries={view.data.entries} truncated={view.data.truncated} filter={filter} page={page} onFilter={change} onReset={() => { setFilter(NO_FILTER); setPage(1); }} onPage={setPage} />)}
      </PageFrame>
    </section>
  );
}

type ListProps = {
  entries: Extract<ActionLogState, { kind: "ready" }>["data"]["entries"];
  truncated: boolean;
  filter: ActionFilter;
  page: number;
  onFilter: (next: Partial<ActionFilter>) => void;
  onReset: () => void;
  onPage: (page: number) => void;
};
const roleOptions = (["institution_admin", "registry_clerk", "operator"] as const).map((value) => ({ value, label: t.roles[value] }));

/** Filters (action, the actor's role, the actor's name) and pages over the entries the server sent. */
function ActionLogList({ entries, truncated, filter, page, onFilter, onReset, onPage }: ListProps) {
  useReturnScroll();
  const tableVisit = useTableVisit("institution-actions");
  const names = useLocale().app.adminActionKinds;
  const rows = rowsOf(entries, names);
  const matching = filterRows(rows, filter);
  const view = pageOf(matching, page, useAppearance().look === "Focus" ? 1 : undefined);
  return (
    <Card title={t.entriesTitle} level={2}>
      <div role="search" aria-label={t.filters}>
        <Select label={t.filterAction} placeholder={t.filterAll} options={kindOptions(names, rows, filter.what)} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
        <Select label={t.filterRole} placeholder={t.filterAll} options={roleOptions} value={filter.role} onChange={(event) => onFilter({ role: event.target.value })} />
        <TextField label={t.filterName} hint={t.filterNameHint} value={filter.name} onChange={(event) => onFilter({ name: event.target.value })} />
        {isFiltering(filter) && <Button type="button" onClick={onReset}>{t.filterReset}</Button>}
      </div>
      {matching.length === 0
        ? <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />
        : (
          <>
            <DataTable {...tableVisit} columnPicker={{ scope: "institution-actions", optional: ["actor", "subject"] }}
              caption={t.table} columns={columns} summaryColumn="action" rows={matching} range={{ start: view.from - 1, end: view.to }} rowKey={(row) => row.id} empty="" />
            <p role="status">{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(view.total))}</p>
            {view.pages > 1 && (
              <nav aria-label={t.paging}>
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
