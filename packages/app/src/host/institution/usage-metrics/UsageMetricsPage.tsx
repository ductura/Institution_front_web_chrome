"use client";

import { ActionRow, BarChart, Button, Card, DataTable, Details, Notice, PageFrame, SummaryList, TimeChart, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api";

import { useHost } from "../../context";
import {
  ROLES, STUDENT_STEPS, TEACHER_STEPS, allHidden, nothingCounted, readUsageMetrics, seriesOf,
  type Count, type UsageCall, type UsageMetrics, type UsageRead,
} from "./contract";
import { usageMessages as t } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";

const number = new Intl.NumberFormat("hr-HR");
const dateFormat = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeZone: "UTC" });

/** A count in words: hidden is said hidden, never 0. */
export const shown = (count: Count): string => (count === null ? t.hidden : number.format(count));
const dayTime = (day: string) => Date.parse(`${day}T00:00:00.000Z`);

type DayTableRow = { readonly day: string; readonly counts: Readonly<Record<string, Count>> };

function Active({ metrics }: { metrics: UsageMetrics }) {
  const times = metrics.active.map((row) => dayTime(row.day));
  const rows: DayTableRow[] = metrics.active.map((row) => ({ day: row.day, counts: Object.fromEntries(row.byRole.map((entry) => [entry.role, entry.users])) }));
  const columns: DataTableColumn<DayTableRow>[] = [
    { id: "day", header: t.day, rowHeader: true, cell: (row) => dateFormat.format(dayTime(row.day)) },
    ...ROLES.map((role): DataTableColumn<DayTableRow> => ({ id: role, header: t.roles[role], numeric: true, cell: (row) => shown(row.counts[role] ?? null) })),
  ];
  return (
    <Card level={2} title={t.activeTitle}>
      <p data-appearance-field="chart-description" data-appearance-label="Objašnjenje grafova aktivnosti">{t.chartNote}</p>
      {ROLES.map((role) => (
        <TimeChart key={role} level={3} title={t.roles[role]} times={times}
          series={[{ id: role, label: t.roles[role], values: seriesOf(metrics, role) }]}
          format={(value) => number.format(value)} formatTime={(time) => dateFormat.format(time)} labels={t.chartLabels} lastIsFinalReading />
      ))}
      <Details summary={t.showDaily}>
        <DataTable caption={t.dailyTable} columns={columns} rows={rows} rowKey={(row) => row.day} empty={t.empty} />
      </Details>
    </Card>
  );
}

type FlowTableRow = { readonly step: string; readonly label: string; readonly reached: Count; readonly stoppedAfter: Count };

function Flow({ title, note, rows }: { title: string; note?: string; rows: readonly FlowTableRow[] }) {
  const columns: DataTableColumn<FlowTableRow>[] = [
    { id: "step", header: t.step, rowHeader: true, cell: (row) => row.label },
    { id: "reached", header: t.reached, numeric: true, cell: (row) => shown(row.reached) },
    { id: "stopped", header: t.stoppedAfter, numeric: true, cell: (row) => shown(row.stoppedAfter) },
  ];
  return (
    <Card level={3} title={title}>
      {note !== undefined && <p>{note}</p>}
      <BarChart level={3} title={title} bars={rows.map((row) => ({ id: row.step, label: row.label, value: row.reached }))}
        format={(value) => number.format(value)} labels={t.barLabels} values />
      <DataTable caption={`${title}: ${t.reached.toLowerCase()} i ${t.stoppedAfter.toLowerCase()}`} columns={columns} rows={rows} rowKey={(row) => row.step} empty={t.empty} />
    </Card>
  );
}

function Flows({ metrics }: { metrics: UsageMetrics }) {
  const student = STUDENT_STEPS.map((step) => ({ step, label: t.studentSteps[step], ...pick(metrics.flows.student, step) }));
  const teacher = TEACHER_STEPS.map((step) => ({ step, label: t.teacherSteps[step], ...pick(metrics.flows.teacher, step) }));
  return (
    <Card level={2} title={t.flowsTitle}>
      <p data-appearance-field="flow-intro" data-appearance-label="Uvod u tijek korištenja">{t.flowsLead}</p>
      <Flow title={t.studentFlow} rows={student} />
      <Flow title={t.teacherFlow} note={t.teacherFlowNote} rows={teacher} />
    </Card>
  );
}
const pick = (rows: readonly { step: string; reached: Count; stoppedAfter: Count }[], step: string) => {
  const row = rows.find((one) => one.step === step);
  return { reached: row?.reached ?? null, stoppedAfter: row?.stoppedAfter ?? null };
};

function Numbers({ metrics }: { metrics: UsageMetrics }) {
  const region = useRegion("hr");
  const first = metrics.active[0]!.day;
  const last = metrics.active[metrics.active.length - 1]!.day;
  return (
    <>
      <Card level={2} title={t.title}>
        <SummaryList rows={[
          { id: "source", label: t.sourceLabel, value: t.source },
          { id: "asOf", label: t.asOfLabel, value: region.dateTime(metrics.asOf) },
          { id: "period", label: t.periodLabel, value: t.period(dateFormat.format(dayTime(first)), dateFormat.format(dayTime(last))) },
          { id: "role", label: t.roleLabel, value: t.roleValue },
        ]} />
        <p>{t.rounding}</p>
        <p>{t.threshold(metrics.minimumGroup)}</p>
      </Card>
      {allHidden(metrics) && <Notice>{t.allHidden(metrics.minimumGroup)}</Notice>}
      <Active metrics={metrics} />
      <Flows metrics={metrics} />
    </>
  );
}

function Loaded({ call }: { call: () => UsageCall }) {
  const [state, setState] = useState<UsageRead | { kind: "loading" }>({ kind: "loading" });
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void readUsageMetrics(call()).then(setState);
  }, [call]);
  useEffect(load, [load]);

  if (state.kind === "loading") return <Card level={2} title={t.title} busy />;
  if (state.kind === "denied") return <Notice>{t.readErrors.denied}</Notice>;
  if (state.kind !== "ready") {
    return (
      <>
        <Card level={2} title={t.title} error={t.readErrors[state.kind]} />
        <ActionRow><Button tone="secondary" onClick={load}>{t.retry}</Button></ActionRow>
      </>
    );
  }
  if (nothingCounted(state.metrics)) return <Card level={2} title={t.title} center empty={`${t.empty} ${t.emptyHint}`} />;
  return <Numbers metrics={state.metrics} />;
}

const serverCall = (): UsageCall => createApi();

/**
 * /ustanova/koristenje-sustava (PIL-KORISTENJE-WEB): the institution administrator's aggregate view of use, from
 * institution.usage-metrics.get only, through src/client. Anyone else gets a calm refusal and nothing is read
 * (the server refuses them too). No names, no person, no AI, no cost, no export: only the rounded counts.
 */
export default function UsageMetricsPage({ call = serverCall }: { call?: () => UsageCall }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={role === "admin" ? t.lead : undefined}>
        {role === "admin" ? <Loaded call={call} /> : <Notice>{t.denied}</Notice>}
      </PageFrame>
    </section>
  );
}
