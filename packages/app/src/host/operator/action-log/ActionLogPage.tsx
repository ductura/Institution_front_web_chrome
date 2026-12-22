"use client";

import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { BarChart, Button, Card, ListRow, ListRows, PageFrame, SegmentedControl, Select, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { useHost } from "../../context";
import { kindOptions } from "../kind-names";
import styles from "./action-log.module.css";
import { actionLogMessages as t } from "./messages.hr";
import { readActionLog, type ActionLogState } from "./read";
import { actionsPerDay, CHART_DAYS, filterRows, isFiltering, NO_FILTER, pageOf, rowsOf, type ActionFilter, type ActionRow } from "./view";

const clock = new Intl.DateTimeFormat("hr-HR", { timeStyle: "short", timeZone: "Europe/Zagreb" });
const dayHeading = new Intl.DateTimeFormat("hr-HR", { dateStyle: "full", timeZone: "Europe/Zagreb" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb" });
/** The page's rows in runs of one Zagreb day, in the order given (newest first). */
function groupByDay(rows: readonly ActionRow[]) {
  const groups: { key: string; items: ActionRow[] }[] = [];
  for (const row of rows) {
    const key = dayKey.format(new Date(row.at));
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(row); else groups.push({ key, items: [row] });
  }
  return groups;
}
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
const roleOptions = [
  { value: "", label: t.filterAll },
  ...(["institution_admin", "registry_clerk", "operator"] as const).map((value) => ({ value, label: t.roleChoices[value] })),
];

/** OP-EKRAN-DNEVNIK: the filters, actions per day and the timeline, all from the entries the server sent. */
function ActionLogList({ entries, truncated, filter, page, onFilter, onReset, onPage }: ListProps) {
  useReturnScroll();
  const names = useLocale().app.adminActionKinds;
  const rows = rowsOf(entries, names);
  const matching = filterRows(rows, filter);
  const view = pageOf(matching, page, useAppearance().look === "Focus" ? 1 : undefined);
  const chart = actionsPerDay(matching);
  return (
    <>
      {matching.length > 0 && (
        <div className={styles.chart}>
          <BarChart level={2} title={t.perDay} format={count} labels={chartLabels} names={chart.bars.length <= 7 ? "all" : "ends"} wide flat ceiling={axisTop(chart.bars)} bars={chart.bars} />
          {chart.cut && <p className={styles.note}>{t.cutNote.replace("{days}", String(CHART_DAYS))}</p>}
          {truncated && <p className={styles.note}>{t.partNote}</p>}
        </div>
      )}
      <section className={styles.entries} aria-labelledby="action-log-entries">
        <h2 id="action-log-entries" className={styles.heading}>{t.entriesTitle}</h2>
        <div role="search" aria-label={t.filters} className={styles.filters}>
          <div className={styles.roles}>
            <span aria-hidden="true">{t.filterRole}</span>
            <div className={styles.capsule}>
              <SegmentedControl slide label={t.filterRole} options={roleOptions} value={filter.role} onChange={(role) => onFilter({ role })} />
            </div>
          </div>
          <Select label={t.filterAction} placeholder={t.filterAll} options={kindOptions(names, rows, filter.what)} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
          <TextField label={t.filterName} hint={t.filterNameHint} value={filter.name} onChange={(event) => onFilter({ name: event.target.value })} />
          {isFiltering(filter) && <Button type="button" tone="secondary" onClick={onReset}>{t.filterReset}</Button>}
        </div>
        {matching.length === 0
          ? (
            <div role="status" className={styles.none}>
              <h3 className={styles.day}>{t.noMatchTitle}</h3>
              <p className={styles.note}>{t.noMatchBody}</p>
            </div>
          )
          : (
            <>
              <div role="group" aria-label={t.table}>
                {groupByDay(view.items).map((group) => (
                  <section key={group.key} aria-labelledby={`action-day-${group.key}`} className={styles.group}>
                    <h3 id={`action-day-${group.key}`} className={styles.day}>{dayHeading.format(new Date(`${group.key}T12:00:00Z`))}</h3>
                    <ListRows>
                      {group.items.map((row: ActionRow) => (
                        <ListRow
                          key={row.id}
                          name={row.action}
                          meta={(
                            <>
                              <span className={styles.who}>{t.actor}: {row.actor}</span>
                              {row.subject !== t.noSubject && <span className={styles.who}>{t.subject}: {row.subject}</span>}
                            </>
                          )}
                          status={<time className={styles.time} dateTime={row.at}>{clock.format(new Date(row.at))}</time>}
                        />
                      ))}
                    </ListRows>
                  </section>
                ))}
              </div>
              <p role="status" className={styles.note}>{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(view.total))}</p>
              {view.pages > 1 && (
                <nav aria-label={t.paging} className={styles.paging}>
                  <Button type="button" disabled={view.page === 1} onClick={() => onPage(view.page - 1)}>{t.previous}</Button>
                  <span>{t.pageOf.replace("{page}", String(view.page)).replace("{pages}", String(view.pages))}</span>
                  <Button type="button" disabled={view.page === view.pages} onClick={() => onPage(view.page + 1)}>{t.next}</Button>
                </nav>
              )}
            </>
          )}
        {truncated && <p className={styles.note}>{t.truncated.replace("{count}", String(entries.length))}</p>}
        <p className={styles.note}>{t.privacy}</p>
      </section>
    </>
  );
}
