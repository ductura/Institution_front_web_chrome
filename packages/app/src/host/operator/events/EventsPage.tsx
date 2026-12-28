"use client";

import { BarChart, Button, Card, LinkArrow, StatTile, TextField, PageFrame } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { SECURITY_KEY } from "../paths";
import styles from "./events.module.css";
import { eventsMessages as t } from "./messages.hr";
import { readEvents, type EventsPage as Page, type EventsState, type SystemEvent } from "./read";
import { eventsPerHour, eventsSummary, visibleEvents } from "./view";

const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const clock = new Intl.DateTimeFormat("hr-HR", { timeStyle: "short", timeZone: "Europe/Zagreb" });
const count = (value: number) => String(value);
const chartLabels = { item: t.hour, value: t.count, none: t.none, empty: t.noHours, show: t.show };

/** OP-EKRAN-DOGADAJI: three tiles, events per hour and the timeline, all from the rows loaded so far. */
function EventsView({ page, prefix, onPrefix, onOlder, moreFailed }: {
  page: Page; prefix: string; onPrefix: (value: string) => void; onOlder: () => void; moreFailed: boolean;
}) {
  const summary = eventsSummary(page.events);
  const rows = visibleEvents(page.events, prefix);
  const partial = page.next !== null;
  return (
    <>
      <section data-appearance-element="event-summary" data-appearance-block="event-summary" aria-label={t.summary} className={styles.tiles}>
        <StatTile title={t.loaded} value={count(summary.total)} detail={partial ? t.loadedPart : t.loadedAll} />
        {summary.common && <StatTile title={t.common} value={summary.common.kind} detail={t.commonCount.replace("{count}", count(summary.common.count))} />}
        {summary.latest && <StatTile title={t.latest} value={clock.format(new Date(summary.latest.at))} detail={summary.latest.kind} />}
      </section>
      <div data-appearance-element="event-chart" data-appearance-block="event-chart" className={styles.chart}>
        <BarChart level={2} title={t.perHour} format={count} labels={chartLabels} names="ends" wide bars={eventsPerHour(rows, new Date())} />
        {partial && <p className={styles.note}>{t.partNote}</p>}
      </div>
      <Card title={t.eventsTitle} level={2}>
        <TextField label={t.filter} hint={t.filterHint} value={prefix} onChange={(e) => onPrefix(e.target.value)} />
        {rows.length === 0 ? <p className={styles.empty}>{t.noMatch}</p> : (
          <ol className={styles.timeline} aria-label={t.table}>
            {rows.map((row: SystemEvent) => (
              <li key={row.seq}>
                <time dateTime={row.at}>{date.format(new Date(row.at))}</time>
                <span className={styles.kind}>{row.kind}</span>
                <span data-appearance-field="event-account" data-appearance-label="Vrsta računa uz događaj" className={styles.account}>{t.account}: {row.accountKind ?? t.noAccount}</span>
              </li>
            ))}
          </ol>
        )}
        {moreFailed && <p role="alert">{t.moreFailed}</p>}
        {partial && <Button tone="secondary" onClick={onOlder}>{t.more}</Button>}
      </Card>
    </>
  );
}

/** F4-PM2-R16: the system's events for the operator. States: loading, empty, error with a retry, no authority (401/403). */
export default function EventsPage() {
  const { base, role } = useHost();
  const [view, setView] = useState<EventsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [prefix, setPrefix] = useState("");
  const [moreFailed, setMoreFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void readEvents().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  async function older(current: Page) {
    if (current.next === null) return;
    setMoreFailed(false);
    const result = await readEvents({ after: current.next });
    if (result.kind !== "ready") { setMoreFailed(true); return; }
    setView({ kind: "ready", data: { events: [...current.events, ...result.data.events], next: result.data.next } });
  }

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="events">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.eventsTitle} level={2} busy />}
        {view.kind === "denied" && (
          <>
            <Card title={t.eventsTitle} level={2} error={t.denied} />
            <p><a href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>
          </>
        )}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.eventsTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && view.data.events.length === 0 && <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />}
        {view.kind === "ready" && view.data.events.length > 0 && (
          <EventsView page={view.data} prefix={prefix} onPrefix={setPrefix} moreFailed={moreFailed} onOlder={() => void older(view.data)} />
        )}
      </PageFrame>
    </section>
  );
}
