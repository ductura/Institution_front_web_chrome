"use client";

import { Grouped } from "../../shared/Grouped";
import { ActionRow, Button, Card, DataTable, Details, PageFrame, SectionPanel, Select, StatTile, Tag, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import { problemReportsMessages as t } from "./messages.hr";
import { categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions, type ReportFilter } from "./filter";
import { escalateReport, readReports, setReportStatus, type ReportStatus, type ReportsState } from "./read";
import { routingFor, viewerOf, type RoutingRow } from "./routing";
import { countByState } from "./summary";
import { reportRows, type ReportRow } from "./view";
import css from "./problem-reports.module.css";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const routingColumns: DataTableColumn<RoutingRow>[] = [
  { id: "category", header: t.category, cell: (row) => row.label, rowHeader: true },
  { id: "handler", header: t.handler, cell: (row) => (row.yours ? <>{row.handler} <Tag>{t.yours}</Tag></> : row.handler) },
];

/**
 * NF-7 OA-7: the problem reports routed to the reader (operator or the faculty's administrator),
 * read from support.problem-reports.get, and the change of a report's state through
 * support.problem-report-status.post. A new state is shown only after the server confirms it.
 * States: loading, empty, error with a retry, no authority (401/403).
 */
export default function ProblemReportsPage() {
  const { role } = useHost();
  const [view, setView] = useState<ReportsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReportFilter>(NO_FILTER);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void readReports().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  async function change(reference: string, name: string, status: ReportStatus) {
    setBusy(reference);
    const result = await setReportStatus(reference, status);
    setBusy(null);
    const say = (text: string) => setNotice(text.replace("{report}", name));
    if (result.kind === "changed") {
      say(t.changedOk);
      setView((current) => current.kind !== "ready" ? current : { kind: "ready", data: { ...current.data, reports: current.data.reports.map((r) => (r.reference === reference ? { ...r, status: result.status, statusChangedAt: result.at } : r)) } });
    } else if (result.kind === "denied") say(t.changeDenied);
    else if (result.kind === "gone") { say(t.changeGone); setAttempt((n) => n + 1); }
    else say(t.changeFailed);
  }

  async function escalate(row: ReportRow, name: string) {
    setBusy(row.reference);
    const result = await escalateReport(row.reference, row.category);
    setBusy(null);
    setNotice((result.kind === "opened" ? t.escalated : result.kind === "denied" ? t.escalateDenied : t.escalateFailed).replace("{report}", name));
  }

  const nameOf = (row: ReportRow) => t.reportName.replace("{n}", String(row.n)).replace("{when}", date.format(new Date(row.createdAt)));
  const reportCard = (row: ReportRow) => {
    const next: ReportStatus = row.status === "received" ? "resolved" : "received";
    const action = next === "resolved" ? t.markResolved : t.markReceived;
    const name = nameOf(row);
    return (
      <Card key={row.reference} title={t.cardTitle.replace("{n}", String(row.n))} level={3}>
        <p>
          <Tag tone={row.status === "received" ? "accent" : "neutral"}>{t.stateNames[row.status]}</Tag>{" "}
          <Tag>{row.category}</Tag>
        </p>
        <p>
          {t.received} <time dateTime={row.createdAt}>{date.format(new Date(row.createdAt))}</time>. {t.routedTo}: {row.handler}.
        </p>
        <p className={css.description}>{row.description}</p>
        <ActionRow>
          <Button size="small" tone="secondary" busy={busy !== null} aria-label={`${action}: ${name}`} onClick={() => void change(row.reference, name, next)}>
            {action}
          </Button>
          {row.status === "received" && (
            <Button size="small" tone="secondary" busy={busy !== null} aria-label={`${t.escalate}: ${name}`} onClick={() => void escalate(row, name)}>
              {t.escalate}
            </Button>
          )}
        </ActionRow>
      </Card>
    );
  };

  const shown = new Set(view.kind === "ready" ? filterReports(view.data.reports, filter).map((r) => r.reference) : []);
  return (
    <section className="page" data-role={role ?? undefined} data-nf7="OA-7">
      <PageFrame title={t.title} lede={t.lead}>
        {notice !== null && <p role="status">{notice}</p>}
        {view.kind === "loading" && <Card title={t.reportsTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.reportsTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.reportsTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (view.data.reports.length === 0
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : (
            <>
              <div className={css.tiles}>
                {countByState(view.data.reports).map((tile) => (
                  <StatTile key={tile.status} level={2} title={t.tileTitles[tile.status]} value={String(tile.count)}
                    detail={view.data.truncated ? t.tileTruncated : undefined} />
                ))}
              </div>
              <SectionPanel title={t.reportsTitle}>
                <div role="group" aria-label={t.filtersTitle} className={css.filters}>
                  <Select label={t.filterCategory} options={categoryOptions} value={filter.category} onChange={(event) => setFilter({ ...filter, category: parseChoice(event.target.value, categoryOptions) })} />
                  <Select label={t.filterState} options={stateOptions} value={filter.status} onChange={(event) => setFilter({ ...filter, status: parseChoice(event.target.value, stateOptions) })} />
                </div>
                <p role="status">{t.filterCount.replace("{shown}", String(shown.size)).replace("{total}", String(view.data.reports.length))}</p>
                {shown.size === 0
                  ? <Card title={t.filteredEmptyTitle} level={3} center empty={t.filteredEmptyBody} />
                  : <Grouped scope="admin-reports" label="Po statusu" items={reportRows(view.data.reports).filter(row=>shown.has(row.reference))}
                      by={row=>t.stateNames[row.status]} alternative={{label:"Po vrsti zahtjeva",by:row=>row.category}}>
                      {items => <div className={css.reports}>{items.map(reportCard)}</div>}
                    </Grouped>}
                {view.data.truncated && <p>{t.truncated.replace("{count}", String(view.data.reports.length))}</p>}
                <p>{t.privacy}</p>
              </SectionPanel>
            </>
          ))}
        <Details summary={t.routingTitle}>
          <DataTable caption={t.routingCaption} columns={routingColumns} rows={routingFor(viewerOf(role))} rowKey={(row) => row.category} empty="" />
          <p>{t.states}</p>
        </Details>
      </PageFrame>
    </section>
  );
}
