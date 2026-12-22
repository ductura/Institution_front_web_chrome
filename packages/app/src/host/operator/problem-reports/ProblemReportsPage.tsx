"use client";

import { Grouped } from "../../shared/Grouped";
import { ActionRow, Button, Card, Details, ListRow, ListRows, PageFrame, Select, Tag } from "@ductura/ui";
import { useState } from "react";

import { useHost } from "../../context";
import { useActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import { problemReportsMessages as t } from "./messages.hr";
import { categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions, type ReportFilter } from "./filter";
import { escalateReport, readReports, setReportStatus, type ReportStatus } from "./read";
import { routingFor, viewerOf } from "./routing";
import { countByState } from "./summary";
import { reportRows, type ReportRow } from "./view";
import css from "./problem-reports.module.css";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });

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
        action={behind && settled.includes(row.reference) ? undefined : (
          <ActionRow>
            <Button size="small" tone="secondary" busy={busy} aria-label={`${action}: ${name}`} onClick={() => void change(row.reference, name, next)}>
              {action}
            </Button>
            {row.status === "received" && (
              <Button size="small" tone="secondary" busy={busy} aria-label={`${t.escalate}: ${name}`} onClick={() => { actions.clear(); setAsking({ row, name }); }}>
                {t.escalate}
              </Button>
            )}
          </ActionRow>
        )}
      />
    );
  };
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
            <>
              <h2 className={css.heading}>{t.reportsTitle}</h2>
              <p className={css.line} data-e2="report-counts">
                {countByState(list.value.reports).map((tile) => `${t.tileTitles[tile.status]}: ${tile.count}`).join(", ")}
                {list.value.truncated ? ` (${t.tileTruncated})` : ""}
              </p>
              <div className={css.panel}>
                <div role="group" aria-label={t.filtersTitle} className={css.filters}>
                  <Select label={t.filterCategory} options={categoryOptions} value={filter.category} onChange={(event) => setFilter({ ...filter, category: parseChoice(event.target.value, categoryOptions) })} />
                  <Select label={t.filterState} options={stateOptions} value={filter.status} onChange={(event) => setFilter({ ...filter, status: parseChoice(event.target.value, stateOptions) })} />
                </div>
                <p role="status">{t.filterCount.replace("{shown}", String(shown.size)).replace("{total}", String(list.value.reports.length))}</p>
                {shown.size === 0
                  ? <p role="status" className={css.line}>{t.filteredEmptyTitle}. {t.filteredEmptyBody}</p>
                  : <Grouped scope="admin-reports" label="Po statusu" items={reportRows(list.value.reports).filter(row=>shown.has(row.reference))}
                      by={row=>t.stateNames[row.status]} alternative={{label:"Po vrsti zahtjeva",by:row=>row.category}}>
                      {items => <ListRows label={t.reportsTitle}>{items.map(reportRow)}</ListRows>}
                    </Grouped>}
                {list.value.truncated && <p>{t.truncated.replace("{count}", String(list.value.reports.length))}</p>}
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

