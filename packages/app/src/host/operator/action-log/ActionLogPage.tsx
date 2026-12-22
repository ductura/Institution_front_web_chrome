"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { Button, Card, DataTable, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../i18n";
import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { actionLogMessages as t } from "./messages.hr";
import { readActionLog, SERVER_PAGE_SIZE, type ActionLogData, type ActionLogRead } from "./read";
import { askedName, isFiltering, isNameTooShort, kindFilterOptions, NO_FILTER, PAGE_SIZE, pageOf, rowsOf, type ActionFilter, type ActionRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const columns: DataTableColumn<ActionRow>[] = [
  { id: "at", sortValue: (row) => row.at, header: t.when, cell: (row) => <time dateTime={row.at}>{date.format(new Date(row.at))}</time>, rowHeader: true },
  { id: "action", sortValue: (row) => row.action, header: t.action, cell: (row) => row.action },
  { id: "actor", sortValue: (row) => row.actor, header: t.actor, cell: (row) => row.actor },
  { id: "subject", sortValue: (row) => row.subject, header: t.subject, cell: (row) => row.subject },
];

/** Sorting works on the rows at hand, so it is offered only when they are the whole result. */
const unsortedColumns = columns.map((column) => ({ ...column, sortValue: undefined }));
/** How long the typed name must rest before the server is asked. */
const NAME_DELAY_MS = 300;

/**
 * NF-7 OA-3: the log of the administrators' and operators' actions, read only, one server page at a time through the
 * shared client. States: loading, empty, error with a retry, and "no authority" (401/403). Once the list stands, a new
 * filter or page loads inside it, so the filters keep their values and focus. The host lets only the operator's and the
 * administrator's accounts in; the entries carry roles and times, never a student.
 */
export default function ActionLogPage() {
  const { role } = useHost();
  const [filter, setFilter] = useReturnState<ActionFilter>("institution-actions.filter", NO_FILTER);
  const [page, setPage] = useReturnState("actions.page", 1);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ asked: string; filtered: string; result: ActionLogRead } | null>(null);
  // The list has been shown once: from then on loading and errors stay inside it.
  const [listed, setListed] = useState(false);
  const size = useAppearance().look === "Focus" ? 1 : PAGE_SIZE;
  const serverPage = Math.floor(((Math.max(1, Math.trunc(page) || 1) - 1) * size) / SERVER_PAGE_SIZE) + 1;
  const names = useLocale().app.adminActionKinds;
  const { role: actorRole } = filter;
  // A kind restored from an earlier visit that is no longer offered is no filter.
  const what = kindFilterOptions(names).some((kind) => kind.value === filter.what) ? filter.what : "";
  const name = askedName(filter.name);
  const filtered = JSON.stringify([what, actorRole, name]);
  const asked = JSON.stringify([filtered, serverPage, attempt]);

  useEffect(() => {
    let active = true;
    void readActionLog({ filter: { what, role: actorRole, name }, page: serverPage }).then((result) => {
      if (!active) return;
      // The log got shorter than the page asked for (or the look changed the page size): start again from the newest.
      if (result.kind === "gone" && serverPage > 1) { setPage(1); return; }
      setAnswer({ asked, filtered, result });
      if (result.kind === "ready") setListed(true);
    });
    return () => { active = false; };
  }, [asked, filtered, what, actorRole, name, serverPage, setPage]);

  const result = answer?.asked === asked ? answer.result : null;
  const retry = () => setAttempt((n) => n + 1);
  // While another page of the same filter loads, its total is still known.
  const known = answer?.filtered === filtered && answer.result.kind === "ready" ? answer.result.data : null;
  const change = (next: Partial<ActionFilter>) => {
    const to = { ...filter, what, ...next };
    setFilter(to);
    // A name too short to search by changes nothing in the list, so the page stays.
    if (to.what !== what || to.role !== actorRole || askedName(to.name) !== name) setPage(1);
  };

  let body;
  if (result?.kind === "denied") body = <Card title={t.entriesTitle} level={2} error={t.denied} />;
  else if (result?.kind === "ready" && result.data.total === 0 && !isFiltering({ what, role: actorRole, name })) body = <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />;
  else if (listed) {
    body = <ActionLogList data={known} loading={result === null} filter={{ ...filter, what }} page={page} size={size}
      onFilter={change} onPage={setPage} onRetry={retry} />;
  } else if (result === null) body = <Card title={t.entriesTitle} level={2} busy />;
  else {
    body = (
      <>
        <Card title={t.entriesTitle} level={2} error={t.unavailable} />
        <Button onClick={retry}>{t.retry}</Button>
      </>
    );
  }
  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-3">
      <PageFrame align="start" title={t.title} lede={t.lead}>{body}</PageFrame>
    </section>
  );
}

type ListProps = {
  /** The last answer for this filter; null while its first page loads and when the read failed. */
  data: ActionLogData | null;
  loading: boolean;
  filter: ActionFilter;
  page: number;
  size: number;
  onFilter: (next: Partial<ActionFilter>) => void;
  onPage: (page: number) => void;
  onRetry: () => void;
};
const roleOptions = (["institution_admin", "registry_clerk", "operator"] as const).map((value) => ({ value, label: t.roles[value] }));

/** Filters (action, the actor's role, the actor's name) and pages; both ask the server. */
function ActionLogList({ data, loading, filter, page, size, onFilter, onPage, onRetry }: ListProps) {
  useReturnScroll();
  const tableVisit = useTableVisit("institution-actions");
  const names = useLocale().app.adminActionKinds;
  // Stays through every state, so the focus has a place when the retry button goes away.
  const filters = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(filter.name);
  const send = useRef(onFilter);
  useEffect(() => { send.current = onFilter; });
  useEffect(() => {
    if (typed === filter.name) return;
    const timer = setTimeout(() => send.current({ name: typed }), NAME_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed, filter.name]);

  const view = pageOf(data?.total ?? 0, page, size);
  const start = (view.from - 1) % SERVER_PAGE_SIZE;
  let list;
  if (!loading && data === null) {
    list = (
      <>
        <Card title={t.failedTitle} level={3} error={t.unavailable} />
        <Button type="button" onClick={() => { filters.current?.focus(); onRetry(); }}>{t.retry}</Button>
      </>
    );
  } else if (!loading && data?.total === 0) list = <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />;
  else {
    list = (
      <>
        <DataTable {...tableVisit} columnPicker={{ scope: "institution-actions", optional: ["actor", "subject"] }}
          caption={t.table} columns={data !== null && data.total <= SERVER_PAGE_SIZE ? columns : unsortedColumns} summaryColumn="action"
          loading={loading} loadingLabel={t.loading} rows={rowsOf(data?.entries ?? [], names)} range={{ start, end: start + size }} rowKey={(row) => row.id} empty="" />
        <p role="status">{loading ? "" : t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(data?.total))}</p>
        {data !== null && data.total > SERVER_PAGE_SIZE && <p>{t.newestFirst}</p>}
        {data !== null && view.pages > 1 && (
          <nav className={fields.actions} aria-label={t.paging}>
            <Button type="button" disabled={view.page === 1} onClick={() => onPage(view.page - 1)}>{t.previous}</Button>
            <span>{t.pageOf.replace("{page}", String(view.page)).replace("{pages}", String(view.pages))}</span>
            <Button type="button" disabled={view.page === view.pages} onClick={() => onPage(view.page + 1)}>{t.next}</Button>
          </nav>
        )}
      </>
    );
  }
  return (
    <Card title={t.entriesTitle} level={2}>
      <div ref={filters} role="search" aria-label={t.filters} tabIndex={-1}>
        <Select label={t.filterAction} placeholder={t.filterAll} options={kindFilterOptions(names)} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
        <Select label={t.filterRole} placeholder={t.filterAll} options={roleOptions} value={filter.role} onChange={(event) => onFilter({ role: event.target.value })} />
        <TextField label={t.filterName} hint={isNameTooShort(typed) ? t.filterNameShort : t.filterNameHint} maxLength={100} value={typed} onChange={(event) => setTyped(event.target.value)} />
        {isFiltering({ ...filter, name: typed }) && <Button type="button" onClick={() => { setTyped(""); onFilter(NO_FILTER); }}>{t.filterReset}</Button>}
      </div>
      {/* Straight in the card: its grid spaces the table, the count and the pages. */}
      {list}
      <p>{t.privacy}</p>
    </Card>
  );
}
