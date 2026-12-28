"use client";

import { Button, Card, DataTable, LinkArrow, PageFrame, StatTile, type DataTableColumn } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { DeskParts } from "../../settings/display/DeskSettings";
import { OverviewPanel } from "../overview/OverviewPanel";
import { useHost } from "../../context";
import { consumptionMessages } from "./consumption/messages.hr";
import { SECURITY_KEY } from "../paths";
import { INSTITUTIONS } from "../institutions/path";
import { institutionsMessages } from "../institutions/messages.hr";
import { CONSUMPTION } from "./consumption/path";
import { pilotMetricsMessages as t } from "./messages.hr";
import { readPilotMetrics, type PilotMetricsData, type PilotMetricsState } from "./read";
import { isEmpty, measuresOf, type MeasureRow } from "./view";
import styles from "./pilot-metrics.module.css";

const number = new Intl.NumberFormat("hr-HR");
const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });

function display({ value, duration }: MeasureRow, minimum: number): string {
  if (value === null) return t.hidden.replace("{minimum}", String(minimum));
  const formatted = number.format(value);
  return duration ? t.milliseconds.replace("{value}", formatted) : formatted;
}

const columnsFor = (minimum: number): DataTableColumn<MeasureRow>[] => [
  { id: "measure", header: t.measure, cell: (row) => row.label, rowHeader: true },
  { id: "value", header: t.value, cell: (row) => display(row, minimum), numeric: true },
];

function MetricsView({ data }: { data: PilotMetricsData }) {
  const rows = measuresOf(data);
  const columns = columnsFor(data.minimumGroup);
  const minimum = String(data.minimumGroup);
  const visible = rows.filter((row): row is MeasureRow & { value: number } => !row.duration && row.value !== null);
  const max = Math.max(1, ...visible.map((row) => row.value));
  return (
    <>
      <section className={styles.measures} aria-labelledby="pilot-measures">
        <h2 id="pilot-measures">{t.overview}</h2>
        <p className={styles.note}>{t.asOf}: <time dateTime={data.asOf}>{date.format(new Date(data.asOf))}</time></p>
        {rows.some((row) => row.value === null) && <p className={styles.note}>{t.hiddenNote.replace("{minimum}", minimum)}</p>}
        {/* No colour by state here: the thresholds are for shares, and these are counts with no agreed limit. */}
        <div className={pageStyles.tiles}>
          {rows.map((row) => (
            <StatTile key={row.id} title={row.label} value={row.value === null ? t.hiddenShort : display(row, data.minimumGroup)}
              detail={row.value === null ? t.hiddenDetail.replace("{minimum}", minimum) : undefined} />
          ))}
        </div>
      </section>
      <Card title={t.chart} level={2}>
        {visible.length > 0 ? (
          <ul className={styles.chart} aria-hidden="true">
            {visible.map((row) => (
              <li key={row.id}>
                <span>{row.label}</span>
                <span className={styles.track}><span style={{ width: `${row.value / max * 100}%` }} /></span>
                <span>{display(row, data.minimumGroup)}</span>
              </li>
            ))}
          </ul>
        ) : <p>{t.noCounts}</p>}
        <DataTable caption={t.table} columns={columns} rows={rows} rowKey={(row) => row.id} empty={t.noMeasures} />
      </Card>
    </>
  );
}

/**
 * WEB-NUZ-OPERATER (NF-7 OA-1, OA-12): the operator's view of the institution, inside the host's
 * shell. Only the aggregates of ops.pilot-metrics.get, through the shared client; the host lets only
 * the operator's account open the page (routes.ts), and the server's 401/403 is shown as a refusal.
 * The states of the prototype: loading, empty, error with "Pokušajte ponovno", and the measures.
 */
export function PilotMetrics() {
  const { base, role } = useHost();
  const [view, setView] = useState<PilotMetricsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readPilotMetrics().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-nf7="OA-1">
      <PageFrame title={t.title} lede={t.lead}>
        <DeskParts board="operator" header={<OverviewPanel attempt={attempt} />} timeline={<>
        <p><a href={appHref(base, CONSUMPTION)}>{consumptionMessages.link}</a></p>
        <p><a href={appHref(base, INSTITUTIONS)}>{institutionsMessages.link}</a></p>
        </>} tasks={<>
        {view.kind === "loading" && <Card title={t.overview} level={2} busy />}
        {view.kind === "denied" && (
          <>
            <Card title={t.overview} level={2} error={t.denied} />
            <p><a href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>
          </>
        )}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.overview} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (isEmpty(view.data)
          ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
          : <MetricsView data={view.data} />)}
        </>} />
      </PageFrame>
    </section>
  );
}
