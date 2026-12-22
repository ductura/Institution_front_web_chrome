"use client";

import { Grouped } from "../../shared/Grouped";
import { Button, Card, DataTable, Dialog, Notice, PageFrame, Select, Tag, type DataTableColumn } from "@ductura/ui";
import { useState } from "react";

import { useHost } from "../../context";
import { Outcome, type Said } from "../../shared/outcome/Outcome";
import { useKeptRead } from "../../shared/outcome/use-kept-read";
import { problemReportsMessages as t } from "./messages.hr";
import { categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions, type ReportFilter } from "./filter";
import { escalateReport, readReports, setReportStatus, type ReportStatus } from "./read";
import { routingFor, viewerOf, type RoutingRow } from "./routing";
import { reportRows, type ReportRow } from "./view";

const load = () => readReports();
const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const routingColumns: DataTableColumn<RoutingRow>[] = [
  { id: "category", header: t.category, cell: (row) => row.label, rowHeader: true },
  { id: "handler", header: t.handler, cell: (row) => (row.yours ? <>{row.handler} <Tag>{t.yours}</Tag></> : row.handler) },
];

/**
 * NF-7 OA-7: the problem reports routed to the reader (operator or the faculty's administrator),
 * read from support.problem-reports.get, and the change of a report's state through
 * support.problem-report-status.post. A new state is shown only after the server confirms it.
 * An escalation is asked for first, because every operator sees the incident. What came of an action stays when the
 * list cannot be read again. States: loading, empty, error with a retry, no authority (401/403).
 */
export default function ProblemReportsPage() {
  const { role } = useHost();
  const { read: view, rereadFailed, reload, replace } = useKeptRead(load);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReportFilter>(NO_FILTER);
  const [said, setSaid] = useState<Said | null>(null);
  const [asking, setAsking] = useState<{ row: ReportRow; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(reference: string, name: string, status: ReportStatus) {
    setSaid(null);
    setBusy(reference);
    const result = await setReportStatus(reference, status);
    setBusy(null);
    const say = (text: string, bad = true) => setSaid({ text: text.replace("{report}", name), bad });
    if (result.kind === "changed") {
      say(t.changedOk, false);
      if (view.kind === "ready") replace({ kind: "ready", data: { ...view.data, reports: view.data.reports.map((r) => (r.reference === reference ? { ...r, status: result.status, statusChangedAt: result.at } : r)) } });
    } else if (result.kind === "denied") say(t.changeDenied);
    else if (result.kind === "gone") { say(t.changeGone); reload(); }
    else say(t.changeFailed);
  }

  /** A refusal or an unknown outcome stays in the dialog, next to the button that would repeat it. */
  async function escalate({ row, name }: { row: ReportRow; name: string }) {
    setProblem(null);
    setBusy(row.reference);
    const result = await escalateReport(row.reference, row.category);
    setBusy(null);
    if (result.kind !== "opened") { setProblem((result.kind === "denied" ? t.escalateDenied : t.escalateFailed).replace("{report}", name)); return; }
    setAsking(null);
    setSaid({ text: t.escalated.replace("{report}", name) });
  }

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
        const next: ReportStatus = row.status === "received" ? "resolved" : "received";
        return (
          <>
            <Button size="small" tone="secondary" busy={busy !== null} aria-label={`${next === "resolved" ? t.markResolved : t.markReceived}: ${nameOf(row)}`} onClick={() => void change(row.reference, nameOf(row), next)}>
              {next === "resolved" ? t.markResolved : t.markReceived}
            </Button>
            {row.status === "received" && (
              <Button size="small" tone="secondary" busy={busy !== null} aria-label={`${t.escalate}: ${nameOf(row)}`} onClick={() => { setSaid(null); setProblem(null); setAsking({ row, name: nameOf(row) }); }}>
                {t.escalate}
              </Button>
            )}
          </>
        );
      },
    },
  ];

  const shown = new Set(view.kind === "ready" ? filterReports(view.data.reports, filter).map((r) => r.reference) : []);
  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-7">
      <PageFrame title={t.title} lede={t.lead}>
        <Outcome said={said} />
        {rereadFailed && <><Notice tone="warn">{t.rereadFailed}</Notice><Button tone="secondary" onClick={reload}>{t.refresh}</Button></>}
        {view.kind === "loading" && <Card title={t.reportsTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.reportsTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.reportsTitle} level={2} error={t.unavailable} />
            <Button onClick={reload}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (view.data.reports.length === 0
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : (
            <Card title={t.reportsTitle} level={2}>
              <div role="group" aria-label={t.filtersTitle}>
                <Select label={t.filterCategory} options={categoryOptions} value={filter.category} onChange={(event) => setFilter({ ...filter, category: parseChoice(event.target.value, categoryOptions) })} />
                <Select label={t.filterState} options={stateOptions} value={filter.status} onChange={(event) => setFilter({ ...filter, status: parseChoice(event.target.value, stateOptions) })} />
              </div>
              <p role="status">{t.filterCount.replace("{shown}", String(shown.size)).replace("{total}", String(view.data.reports.length))}</p>
              {shown.size === 0
                ? <Card title={t.filteredEmptyTitle} level={3} center empty={t.filteredEmptyBody} />
                : <Grouped scope="admin-reports" label="Po statusu" items={reportRows(view.data.reports).filter(row=>shown.has(row.reference))}
                    by={row=>t.stateNames[row.status]} alternative={{label:"Po vrsti zahtjeva",by:row=>row.category}}>
                    {items=><DataTable caption={t.table} columns={columns} rows={items} rowKey={(row) => row.reference} empty="" />}
                  </Grouped>}
              {view.data.truncated && <p>{t.truncated.replace("{count}", String(view.data.reports.length))}</p>}
              <p>{t.privacy}</p>
            </Card>
          ))}
        <Card title={t.routingTitle} level={2}>
          <DataTable caption={t.routingCaption} columns={routingColumns} rows={routingFor(viewerOf(role))} rowKey={(row) => row.category} empty="" />
          <p>{t.states}</p>
        </Card>
        <Dialog
          open={asking !== null} title={t.confirmTitle} onClose={() => setAsking(null)} dismissible={busy === null} error={problem ?? undefined}
          actions={<>
            <Button tone="quiet" disabled={busy !== null} onClick={() => setAsking(null)}>{t.confirmCancel}</Button>
            <Button busy={busy !== null} onClick={() => { if (asking !== null) void escalate(asking); }}>{t.confirmConfirm}</Button>
          </>}
        >
          {asking !== null && <p>{t.confirmBody.replace("{report}", asking.name)}</p>}
        </Dialog>
      </PageFrame>
    </section>
  );
}
