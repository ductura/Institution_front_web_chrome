"use client";

import { Grouped } from "../../shared/Grouped";
import { Button, Card, DataTable, PageFrame, Select, Tag, type DataTableColumn } from "@ductura/ui";
import { useState } from "react";

import { useHost } from "../../context";
import { useActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import { problemReportsMessages as t } from "./messages.hr";
import { categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions, type ReportFilter } from "./filter";
import { escalateReport, readReports, setReportStatus, type ReportStatus } from "./read";
import { routingFor, viewerOf, type RoutingRow } from "./routing";
import { reportRows, type ReportRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const routingColumns: DataTableColumn<RoutingRow>[] = [
  { id: "category", header: t.category, cell: (row) => row.label, rowHeader: true },
  { id: "handler", header: t.handler, cell: (row) => (row.yours ? <>{row.handler} <Tag>{t.yours}</Tag></> : row.handler) },
];

type Asked = { row: ReportRow; name: string };

/**
 * NF-7 OA-7: the problem reports routed to the reader (operator or the faculty's administrator),
 * read from support.problem-reports.get, and the change of a report's state through
 * support.problem-report-status.post. A new state is shown only once the list is read again after the write.
 * An escalation is asked for first, because every operator sees the incident. What came of an action stays when the
 * list cannot be read again, and a report whose change went through is not offered the same change before that. States: loading, empty, error with a retry, no authority (401/403).
 */
export default function ProblemReportsPage() {
  const { role } = useHost();
  const actions = useActionList(() => readReports());
  const { list, busy, refreshing, refresh } = actions;
  const [filter, setFilter] = useState<ReportFilter>(NO_FILTER);
  const [asking, setAsking] = useState<Asked | null>(null);
  /** Reports whose last change the shown list may not carry yet. */
  const [settled, setSettled] = useState<readonly string[]>([]);
  const behind = refreshing || (list.kind === "ok" && list.stale);

  async function change(reference: string, name: string, status: ReportStatus) {
    const outcome = await actions.act(() => setReportStatus(reference, status), {
      done: t.changedOk.replace("{report}", name),
      refused: (refusal) => (refusal.status === 404 ? t.changeGone.replace("{report}", name) : undefined),
    });
    if (outcome?.kind === "done" || (outcome?.kind === "refused" && outcome.status === 404)) settle(reference);
  }

  async function escalate({ row, name }: Asked) {
    const outcome = await actions.act(() => escalateReport(row.reference, row.category), {
      done: t.escalated.replace("{report}", name), unconfirmed: t.escalateUnconfirmed.replace("{report}", name),
    });
    if (outcome?.kind === "done") settle(row.reference);
    return outcome;
  }

  const settle = (reference: string) => setSettled((known) => (known.includes(reference) ? known : [...known, reference]));
  const nameOf = (row: ReportRow) => t.reportName.replace("{n}", String(row.n)).replace("{when}", date.format(new Date(row.createdAt)));
  const columns: DataTableColumn<ReportRow>[] = [
    { id: "number", header: t.number, cell: (row) => row.n, rowHeader: true },
    { id: "createdAt", header: t.received, cell: (row) => <time dateTime={row.createdAt}>{date.format(new Date(row.createdAt))}</time> },
    { id: "category", header: t.category, cell: (row) => row.category },
    { id: "handler", header: t.routedTo, cell: (row) => row.handler },
    { id: "description", header: t.description, cell: (row) => row.description },
    { id: "status", header: t.state, cell: (row) => t.stateNames[row.status] },
    {
      id: "action", header: t.actionColumn,
      cell: (row) => {
        if (behind && settled.includes(row.reference)) return null;
        const next: ReportStatus = row.status === "received" ? "resolved" : "received";
        return (
          <>
            <Button size="small" tone="secondary" busy={busy} aria-label={`${next === "resolved" ? t.markResolved : t.markReceived}: ${nameOf(row)}`} onClick={() => void change(row.reference, nameOf(row), next)}>
              {next === "resolved" ? t.markResolved : t.markReceived}
            </Button>
            {row.status === "received" && (
              <Button size="small" tone="secondary" busy={busy} aria-label={`${t.escalate}: ${nameOf(row)}`} onClick={() => { actions.clear(); setAsking({ row, name: nameOf(row) }); }}>
                {t.escalate}
              </Button>
            )}
          </>
        );
      },
    },
  ];

  const shown = new Set(list.kind === "ok" ? filterReports(list.value.reports, filter).map((r) => r.reference) : []);
  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-7">
      <PageFrame title={t.title} lede={t.lead}>
        <ActionResult actions={actions} hold={asking !== null} />
        {list.kind === "loading" && <Card title={t.reportsTitle} level={2} busy />}
        {(list.kind === "denied" || list.kind === "signedOut") && <Card title={t.reportsTitle} level={2} error={t.denied} />}
        {list.kind === "unavailable" && (
          <>
            <Card title={t.reportsTitle} level={2} error={t.unavailable} />
            <Button onClick={() => refresh()}>{t.retry}</Button>
          </>
        )}
        {list.kind === "ok" && (list.value.reports.length === 0
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : (
            <Card title={t.reportsTitle} level={2}>
              <div role="group" aria-label={t.filtersTitle}>
                <Select label={t.filterCategory} options={categoryOptions} value={filter.category} onChange={(event) => setFilter({ ...filter, category: parseChoice(event.target.value, categoryOptions) })} />
                <Select label={t.filterState} options={stateOptions} value={filter.status} onChange={(event) => setFilter({ ...filter, status: parseChoice(event.target.value, stateOptions) })} />
              </div>
              <p role="status">{t.filterCount.replace("{shown}", String(shown.size)).replace("{total}", String(list.value.reports.length))}</p>
              {shown.size === 0
                ? <Card title={t.filteredEmptyTitle} level={3} center empty={t.filteredEmptyBody} />
                : <Grouped scope="admin-reports" label="Po statusu" items={reportRows(list.value.reports).filter(row=>shown.has(row.reference))}
                    by={row=>t.stateNames[row.status]} alternative={{label:"Po vrsti zahtjeva",by:row=>row.category}}>
                    {items=><DataTable caption={t.table} columns={columns} rows={items} rowKey={(row) => row.reference} empty="" />}
                  </Grouped>}
              {list.value.truncated && <p>{t.truncated.replace("{count}", String(list.value.reports.length))}</p>}
              <p>{t.privacy}</p>
            </Card>
          ))}
        <Card title={t.routingTitle} level={2}>
          <DataTable caption={t.routingCaption} columns={routingColumns} rows={routingFor(viewerOf(role))} rowKey={(row) => row.category} empty="" />
          <p>{t.states}</p>
        </Card>
        <ConfirmAction
          actions={actions} open={asking !== null} title={t.confirmTitle} confirmLabel={t.confirmConfirm}
          onConfirm={async () => (asking === null ? null : escalate(asking))} onClose={() => setAsking(null)}
        >
          {asking !== null && <p>{t.confirmBody.replace("{report}", asking.name)}</p>}
        </ConfirmAction>
      </PageFrame>
    </section>
  );
}
