"use client";

import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { BarChart, Button, Card, ListRow, ListRows, PageFrame, SegmentedControl, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../i18n";
import { useHost } from "../../context";
import styles from "./action-log.module.css";
import { actionLogMessages as t } from "./messages.hr";
import { readActionLog, SERVER_PAGE_SIZE, type ActionLogData, type ActionLogRead } from "./read";
import { actionsPerDay, askedName, CHART_DAYS, isFiltering, isNameTooShort, kindFilterOptions, NO_FILTER, PAGE_SIZE, pageOf, rowsOf, type ActionFilter, type ActionRow } from "./view";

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
      <PageFrame title={t.title} lede={t.lead}>{body}</PageFrame>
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
const roleOptions = [
  { value: "", label: t.filterAll },
  ...(["institution_admin", "registry_clerk", "operator"] as const).map((value) => ({ value, label: t.roleChoices[value] })),
];

/** OP-EKRAN-DNEVNIK: the filters and pages, which ask the server, and actions per day and the timeline from its answer. */
function ActionLogList({ data, loading, filter, page, size, onFilter, onPage, onRetry }: ListProps) {
  useReturnScroll();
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
  // The chart stands above the filters: while an answer is awaited the last one stays, so the field in use does not jump.
  const [charted, setCharted] = useState(data);
  if (data !== null && data !== charted) setCharted(data);
  const drawn = loading ? charted : data;

  const view = pageOf(data?.total ?? 0, page, size);
  const start = (view.from - 1) % SERVER_PAGE_SIZE;
  let list;
  if (loading) list = <p role="status" aria-busy="true" className={styles.note}>{t.loading}</p>;
  else if (data === null) {
    list = (
      <>
        <Card title={t.failedTitle} level={3} error={t.unavailable} />
        <div><Button type="button" onClick={() => { filters.current?.focus(); onRetry(); }}>{t.retry}</Button></div>
      </>
    );
  } else if (data.total === 0) {
    list = (
      <div role="status" className={styles.none}>
        <h3 className={styles.day}>{t.noMatchTitle}</h3>
        <p className={styles.note}>{t.noMatchBody}</p>
      </div>
    );
  } else {
    list = (
      <>
        <div role="group" aria-label={t.table}>
          {groupByDay(rowsOf(data.entries, names).slice(start, start + size)).map((group) => (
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
        <p role="status" className={styles.note}>{t.shown.replace("{from}", String(view.from)).replace("{to}", String(view.to)).replace("{total}", String(data.total))}</p>
      </>
    );
  }
  return (
    <>
      {drawn !== null && drawn.total > 0 && <ActionChart data={drawn} />}
      <section className={styles.entries} aria-labelledby="action-log-entries">
        <h2 id="action-log-entries" className={styles.heading}>{t.entriesTitle}</h2>
        <div ref={filters} role="search" aria-label={t.filters} tabIndex={-1} className={styles.filters}>
          <div className={styles.roles}>
            <span aria-hidden="true">{t.filterRole}</span>
            <div className={styles.capsule}>
              <SegmentedControl slide label={t.filterRole} options={roleOptions} value={filter.role} onChange={(role) => onFilter({ role })} />
            </div>
          </div>
          <Select label={t.filterAction} placeholder={t.filterAll} options={kindFilterOptions(names)} value={filter.what} onChange={(event) => onFilter({ what: event.target.value })} />
          <TextField label={t.filterName} hint={isNameTooShort(typed) ? t.filterNameShort : t.filterNameHint} maxLength={100} value={typed} onChange={(event) => setTyped(event.target.value)} />
          {isFiltering({ ...filter, name: typed }) && <Button type="button" tone="secondary" onClick={() => { setTyped(""); onFilter(NO_FILTER); }}>{t.filterReset}</Button>}
        </div>
        {list}
        {data !== null && view.pages > 1 && (
          <nav aria-label={t.paging} className={styles.paging}>
            <Button type="button" disabled={view.page === 1} onClick={() => onPage(view.page - 1)}>{t.previous}</Button>
            <span>{t.pageOf.replace("{page}", String(view.page)).replace("{pages}", String(view.pages))}</span>
            <Button type="button" disabled={view.page === view.pages} onClick={() => onPage(view.page + 1)}>{t.next}</Button>
          </nav>
        )}
        <p className={styles.note}>{t.privacy}</p>
      </section>
    </>
  );
}

/** Actions per day, counted from the server page in view; the note says so when the log has more than that. */
function ActionChart({ data }: { data: ActionLogData }) {
  const chart = actionsPerDay(rowsOf(data.entries));
  return (
    <div className={styles.chart}>
      <BarChart level={2} title={t.perDay} format={count} labels={chartLabels} names={chart.bars.length <= 7 ? "all" : "ends"} wide flat ceiling={axisTop(chart.bars)} bars={chart.bars} />
      {chart.cut && <p className={styles.note}>{t.cutNote.replace("{days}", String(CHART_DAYS))}</p>}
      {data.total > SERVER_PAGE_SIZE && <p className={styles.note}>{t.partNote}</p>}
    </div>
  );
}
