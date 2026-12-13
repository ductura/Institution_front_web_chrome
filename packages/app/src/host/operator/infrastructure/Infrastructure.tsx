"use client";

import { BarChart, binned, Button, Card, Gauge, PageFrame, SegmentedControl, StatTile, StatusMark, TimeChart } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { INFRASTRUCTURE_PERMISSION_ACCOUNTS } from "../../../routes";
import { infrastructurePermissionMessages } from "../infrastructure-permission/messages.hr";
import { INFRASTRUCTURE_PERMISSION } from "../paths";
import pageStyles from "../operator-page.module.css";
import { infrastructureMessages as t } from "./messages.hr";
import { readInfrastructure, type InfrastructureMetrics, type InfrastructureRange, type InfrastructureState } from "./read";
import { bytesText, columnsOf, CONNECTION_ORDER, durationText, hostReports, memoryCeiling, shareOf, levelOfLoad, levelOfShare, toneOf } from "./view";
import styles from "./infrastructure.module.css";

const RANGES: readonly InfrastructureRange[] = ["5m", "15m", "1h"];
const whole = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 0 });
const fine = new Intl.NumberFormat("hr-HR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat("hr-HR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Zagreb" });
const moment = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });

const percent = (value: number) => `${whole.format(value)} %`;
const load = (value: number) => fine.format(value);
const time = (value: number) => clock.format(new Date(value));
const chartLabels = { series: t.table.series, min: t.table.min, max: t.table.max, average: t.table.average, last: t.table.last, none: t.none, empty: t.empty };
const barLabels = { item: t.table.period, value: t.table.value, none: t.none, empty: t.empty, show: t.table.show, state: t.table.state };
const word = (level: ReturnType<typeof levelOfShare>) => (level ? t.level[level] : undefined);


function Board({ data }: { data: InfrastructureMetrics }) {
  const { host } = data;
  const columns = columnsOf(data.series);
  const ceiling = memoryCeiling(host);
  const memoryShare = shareOf(host.memoryUsedBytes, ceiling);
  const cpuBars = binned(columns.cpu, 40);
  const perBar = Math.max(1, Math.ceil(columns.times.length / 40));
  const cores = host.coreLimit ?? host.cores ?? null;
  const cpuLevel = levelOfShare(host.cpuBusyPercent);
  const memoryLevel = levelOfShare(memoryShare);
  const loadLevel = levelOfLoad(host.load1, cores);
  const serversLevel = data.cluster.serversReporting > 0 ? "ok" : "critical";
  return (
    <div className={styles.board}>
      <div className={styles.chart}>
        <TimeChart level={2} title={t.cpuBusy} times={columns.times} series={[{ id: "cpu", label: t.cpu, values: columns.cpu }]}
          format={percent} formatTime={time} labels={chartLabels} ceiling={100} tone={cpuLevel} state={word(cpuLevel)} />
      </div>
      <div className={styles.chart}>
        <TimeChart level={2} title={t.memory} times={columns.times} area format={bytesText} formatTime={time} labels={chartLabels}
          series={[{ id: "used", label: t.memoryUsed, values: columns.memory }, { id: "resident", label: t.processMemory, values: columns.resident }]} />
      </div>
      <div className={styles.gauge}>
        <Gauge level={2} title={t.cpu} percent={host.cpuBusyPercent ?? null} none={t.none} tone={cpuLevel} state={cpuLevel && t.level[cpuLevel]}
          display={host.cpuBusyPercent == null ? t.none : percent(host.cpuBusyPercent)}
          detail={host.cores == null ? undefined : t.cores.replace("{count}", String(host.coreLimit ?? host.cores))} />
      </div>
      <div className={styles.gauge}>
        <Gauge level={2} title={t.memory} percent={memoryShare} none={t.none} tone={memoryLevel} state={memoryLevel && t.level[memoryLevel]} display={memoryShare === null ? t.none : percent(memoryShare)}
          detail={host.memoryUsedBytes == null || ceiling === null ? undefined
            : t.ofTotal.replace("{used}", bytesText(host.memoryUsedBytes)).replace("{total}", bytesText(ceiling))} />
      </div>
      <div className={styles.stats}>
        <StatTile level={2} title={t.uptime} value={durationText(data.process.uptimeSeconds)}
          detail={host.uptimeSeconds == null ? undefined : t.hostUptime.replace("{value}", durationText(host.uptimeSeconds))} />
        <StatTile level={2} title={t.servers} value={whole.format(data.cluster.serversReporting)} detail={t.serversDetail}
          tone={serversLevel} state={t.level[serversLevel]} />
      </div>
      <div className={styles.wide}>
        <TimeChart level={2} title={t.loadOverTime} times={columns.times} area series={[{ id: "load1", label: t.load, values: columns.load }]}
          format={load} formatTime={time} labels={chartLabels} tone={loadLevel} state={word(loadLevel)}
          reference={host.cores == null ? undefined : { value: host.coreLimit ?? host.cores, label: t.cores.replace("{count}", String(host.coreLimit ?? host.cores)) }} />
      </div>
      <div className={styles.side}>
        <BarChart level={2} title={t.loadAverages} format={load} labels={barLabels} values
          bars={[
            { id: "1", label: t.minutes.one, value: host.load1 ?? null, tone: levelOfLoad(host.load1, cores), state: word(levelOfLoad(host.load1, cores)) },
            { id: "5", label: t.minutes.five, value: host.load5 ?? null, tone: levelOfLoad(host.load5, cores), state: word(levelOfLoad(host.load5, cores)) },
            { id: "15", label: t.minutes.fifteen, value: host.load15 ?? null, tone: levelOfLoad(host.load15, cores), state: word(levelOfLoad(host.load15, cores)) },
          ]} />
      </div>
      <div className={styles.full}>
        <BarChart level={2} title={t.cpuBars} format={percent} labels={{ ...barLabels, item: t.table.item }} ceiling={100} names="ends" wide
          bars={cpuBars.map((value, index) => ({ id: String(index), label: time(columns.times[Math.min(columns.times.length - 1, index * perBar)] ?? 0), value, tone: levelOfShare(value), state: word(levelOfShare(value)) }))} />
      </div>
      <div className={styles.full}>
        <Card title={t.connections} level={2}>
          <ul className={styles.connections}>
            {CONNECTION_ORDER.map((id) => (
              <li key={id} data-tone={toneOf(data.connections[id])}>
                <StatusMark status={toneOf(data.connections[id])} />
                <span className={styles.name}>{t.connection[id]}</span>
                <span className={styles.state}>{t.state[data.connections[id]]}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/**
 * DIZ-INFRA: the board of the servers' load for whoever holds the grant "infrastruktura". Only what
 * infrastructure.metrics.get carries: processor, load, memory, running time, the servers that report and
 * the six connections. Every chart has its numbers as a table beside it; nothing here names a machine.
 */
export function Infrastructure() {
  const { role, base, accounts = [] } = useHost();
  const canGrant = INFRASTRUCTURE_PERMISSION_ACCOUNTS.some((kind) => accounts.includes(kind));
  const [range, setRange] = useState<InfrastructureRange>("15m");
  const [view, setView] = useState<InfrastructureState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const seconds = view.kind === "ready" ? view.data.sampleIntervalSeconds : null;

  useEffect(() => {
    let active = true;
    void readInfrastructure(range).then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [range, attempt]);

  useEffect(() => {
    if (seconds === null) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") setAttempt((n) => n + 1); }, seconds * 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-screen="infrastructure">
      <PageFrame title={t.title} lede={t.lead}>
        <div className={styles.controls}>
          <SegmentedControl className={styles.range} label={t.range} value={range} slide onChange={(value) => setRange(value as InfrastructureRange)}
            options={RANGES.map((value) => ({ value, label: t.ranges[value] }))} />
          <Button onClick={() => setAttempt((n) => n + 1)}>{t.refresh}</Button>
          {view.kind === "ready" && (
            <p className={styles.asOf}>
              {t.measuredAt}: <time dateTime={view.data.at}>{moment.format(new Date(view.data.at))}</time>. {t.everySeconds.replace("{seconds}", String(view.data.sampleIntervalSeconds))}
            </p>
          )}
        </div>
        {view.kind === "loading" && <Card title={t.title} level={2} busy />}
        {view.kind === "denied" && <Card title={t.title} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && !hostReports(view.data.host) && <Card title={t.cpu} level={2} empty={t.noHost} />}
        {/* OPER-INFRA-DODJELA: the operator grants the permission; the link follows the account kinds the page admits,
            not the shell role (an operator who also teaches has role "teacher"). */}
        {canGrant && <p><a href={appHref(base, INFRASTRUCTURE_PERMISSION)} data-e2="infra-permission-link">{infrastructurePermissionMessages.infrastructureLink}</a></p>}
      </PageFrame>
      {view.kind === "ready" && <Board data={view.data} />}
    </section>
  );
}
