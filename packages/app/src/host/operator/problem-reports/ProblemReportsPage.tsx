"use client";

import { Grouped } from "../../shared/Grouped";
import { ActionRow, Button, Card, Details, ListRow, ListRows, PageFrame, Select, Tag } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import { problemReportsMessages as t } from "./messages.hr";
import { categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions, type ReportFilter } from "./filter";
import { escalateReport, readReports, setReportStatus, type ReportStatus, type ReportsState } from "./read";
import { routingFor, viewerOf } from "./routing";
import { countByState } from "./summary";
import { reportRows, type ReportRow } from "./view";
import css from "./problem-reports.module.css";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });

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
  const reportRow = (row: ReportRow) => {
    const next: ReportStatus = row.status === "received" ? "resolved" : "received";
    const action = next === "resolved" ? t.markResolved : t.markReceived;
    const name = nameOf(row);
    return (
      <ListRow
        key={row.reference}
        name={<>{t.cardTitle.replace("{n}", String(row.n))} <span className={css.category}>{row.category}</span></>}
        meta={
          <>
            <span className={css.line}>{t.received} <time dateTime={row.createdAt}>{date.format(new Date(row.createdAt))}</time>. {t.routedTo}: {row.handler}.</span>
            <span className={css.description}>{row.description}</span>
          </>
        }
        status={<Tag tone={row.status === "received" ? "accent" : "neutral"}>{t.stateNames[row.status]}</Tag>}
        action={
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
        }
      />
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
              <h2 className={css.heading}>{t.reportsTitle}</h2>
              <p className={css.line} data-e2="report-counts">
                {countByState(view.data.reports).map((tile) => `${t.tileTitles[tile.status]}: ${tile.count}`).join(", ")}
                {view.data.truncated ? ` (${t.tileTruncated})` : ""}
              </p>
              <div className={css.panel}>
                <div role="group" aria-label={t.filtersTitle} className={css.filters}>
                  <Select label={t.filterCategory} options={categoryOptions} value={filter.category} onChange={(event) => setFilter({ ...filter, category: parseChoice(event.target.value, categoryOptions) })} />
                  <Select label={t.filterState} options={stateOptions} value={filter.status} onChange={(event) => setFilter({ ...filter, status: parseChoice(event.target.value, stateOptions) })} />
                </div>
                <p role="status">{t.filterCount.replace("{shown}", String(shown.size)).replace("{total}", String(view.data.reports.length))}</p>
                {shown.size === 0
                  ? <p role="status" className={css.line}>{t.filteredEmptyTitle}. {t.filteredEmptyBody}</p>
                  : <Grouped scope="admin-reports" label="Po statusu" items={reportRows(view.data.reports).filter(row=>shown.has(row.reference))}
                      by={row=>t.stateNames[row.status]} alternative={{label:"Po vrsti zahtjeva",by:row=>row.category}}>
                      {items => <ListRows label={t.reportsTitle}>{items.map(reportRow)}</ListRows>}
                    </Grouped>}
                {view.data.truncated && <p>{t.truncated.replace("{count}", String(view.data.reports.length))}</p>}
                <p>{t.privacy}</p>
              </div>
            </>
          ))}
        <Details summary={t.routingTitle} className={css.routing}>
          <table className={css.table}>
            <caption>{t.routingCaption}</caption>
            <thead><tr><th scope="col">{t.category}</th><th scope="col">{t.handler}</th></tr></thead>
            <tbody>
              {routingFor(viewerOf(role)).map((row) => (
                <tr key={row.category}><th scope="row">{row.label}</th><td>{row.handler}{row.yours && <> <Tag>{t.yours}</Tag></>}</td></tr>
              ))}
            </tbody>
          </table>
          <p>{t.states}</p>
        </Details>
      </PageFrame>
    </section>
  );
}

