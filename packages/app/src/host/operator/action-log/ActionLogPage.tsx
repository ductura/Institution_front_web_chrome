"use client";

import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { BarChart, Button, Card, PageFrame, SegmentedControl, Select, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import styles from "./action-log.module.css";
import { actionLogMessages as t } from "./messages.hr";
import { readActionLog, type ActionLogState } from "./read";
import { actionsPerDay, CHART_DAYS, filterRows, isFiltering, NO_FILTER, pageOf, rowsOf, type ActionFilter, type ActionRow } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const count = (value: number) => String(value);
/** A multiple of four, so that the four steps of the axis are whole actions. */
const axisTop = (bars: readonly { value: number }[]) => Math.max(1, Math.ceil(Math.max(0, ...bars.map((bar) => bar.value)) / 4)) * 4;
const chartLabels = { item: t.day, value: t.count, none: t.none, empty: t.noDays, show: t.show };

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
      <PageFrame title={t.title} lede={t.lead}>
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
const actionOptions = Object.entries(t.actions).map(([value, label]) => ({ value, label }));
const roleOptions = [
  { value: "", label: t.filterAll },
  ...(["institution_admin", "registry_clerk", "operator"] as const).map((value) => ({ value, label: t.roleChoices[value] })),
];

/** OP-EKRAN-DNEVNIK: the filters, actions per day and the timeline, all from the entries the server sent. */
function ActionLogList({ entries, truncated, filter, page, onFilter, onReset, onPage }: ListProps) {
  useReturnScroll();
  const rows = rowsOf(entries);
  const matching = filterRows(rows, filter);
  const view = pageOf(matching, page, useAppearance().look === "Focus" ? 1 : undefined);
  const chart = actionsPerDay(matching);
  return (
    <>
      {matching.length > 0 && (
        <div className={styles.chart}>
          <BarChart level={2} title={t.perDay} format={count} labels={chartLabels} names="ends" wide ceiling={axisTop(chart.bars)} bars={chart.bars} />
          {chart.cut && <p className={styles.note}>{t.cutNote.replace("{days}", String(CHART_DAYS))}</p>}
          {truncated && <p className={styles.note}>{t.partNote}</p>}
        </div>
      )}
      <Card title={t.entriesTitle} level={2}>
        <div role="search" aria-label={t.filters} className={styles.filters}>
          <div className={styles.roles}>
            <span aria-hidden="true">{t.filterRole}</span>
            <div className={styles.capsule}>
              <SegmentedControl slide label={t.filterRole} options={roleOptions} value={filter.role} onChange={(role) => onFilter({ role })} />
            </div>
          </div>
          <div className={styles.fields}>
            <Select label={t.filterAction} placeholder={t.filterAll} options={actionOptions} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
            <TextField label={t.filterName} hint={t.filterNameHint} value={filter.name} onChange={(event) => onFilter({ name: event.target.value })} />
          </div>
          {isFiltering(filter) && <Button type="button" onClick={onReset}>{t.filterReset}</Button>}
        </div>
        {matching.length === 0
          ? <Card title={t.noMatchTitle} level={3} empty={t.noMatchBody} />
          : (
            <>
              <ol className={styles.timeline} aria-label={t.table}>
                {view.items.map((row: ActionRow) => (
                  <li key={row.id}>
                    <time dateTime={row.at}>{date.format(new Date(row.at))}</time>
                    <span className={styles.action}>{row.action}</span>
                    <span className={styles.who}>{t.actor}: {row.actor}</span>
                    {row.subject !== t.noSubject && <span className={styles.who}>{t.subject}: {row.subject}</span>}
                  </li>
                ))}
              </ol>
              <p role="status">{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(view.total))}</p>
              {view.pages > 1 && (
                <nav aria-label={t.paging} className={styles.paging}>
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
    </>
  );
}
