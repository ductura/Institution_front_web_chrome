"use client";

import { ActionRow, Button, Card, DataTable, Dialog, KeyValueList, Notice, PageFrame, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { useHost } from "../../context";
import type { Stamp } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import pageStyles from "../operator-page.module.css";
import type { RunData, ToolEntry, ToolId, ToolRun } from "./contract";
import { toolsMessages as t } from "./messages.hr";
import { serverToolsSource, type ToolsSource, type ToolsState } from "./read";
import { resultRows, trailRow, type TrailRow } from "./view";

const trailColumns: DataTableColumn<TrailRow>[] = [
  { id: "started", header: t.columns.started, cell: (row) => row.started, rowHeader: true },
  { id: "outcome", header: t.columns.outcome, cell: (row) => row.outcome },
  { id: "count", header: t.columns.count, cell: (row) => row.count },
  { id: "actor", header: t.columns.actor, cell: (row) => row.actor },
  { id: "runId", header: t.columns.runId, cell: (row) => row.id },
];

type CardProps = {
  tool: ToolEntry;
  /** This tool's runs of the trail, newest first. */
  runs: readonly ToolRun[];
  truncated: boolean;
  stamp: Stamp;
  result: RunData | undefined;
  onAsk: (tool: ToolEntry) => void;
};

/**
 * One tool: what it does, whether it changes anything, its button (or why it cannot run), its last run with the
 * outcome in words, the result just confirmed, and its own trail. A tool the server cannot run has no trail.
 */
function ToolCard({ tool, runs, truncated, stamp, result, onAsk }: CardProps) {
  const text = t.tools[tool.tool];
  const rows = runs.map((run) => trailRow(run, stamp));
  const last = rows[0];
  return (
    <Card title={text.name} level={2}>
      <p>{text.what}</p>
      <p>{t.kinds[tool.kind]}</p>
      {!tool.available ? <p>{t.notRunnable}</p>
        : tool.allowed === false ? <p>{t.refused.forbidden}</p>
          : <ActionRow><Button tone={tool.kind === "repair" ? "primary" : "secondary"} onClick={() => onAsk(tool)}>{text.run}</Button></ActionRow>}
      {last !== undefined && (
        <KeyValueList items={[
          { id: "last", label: t.lastRun, value: last.started },
          { id: "lastOutcome", label: t.columns.outcome, value: last.outcome },
        ]} />
      )}
      <div role="status" aria-live="polite">
        {result !== undefined && (
          <section aria-label={`${t.resultTitle}: ${text.name}`} data-e2="tool-result" data-outcome={result.run.outcome ?? undefined}>
            <h3>{t.resultTitle}</h3>
            <KeyValueList items={[
              { id: "outcome", label: t.columns.outcome, value: result.run.outcome === null ? t.outcomes.open : t.outcomes[result.run.outcome] },
              ...resultRows(result.result),
              { id: "runId", label: t.columns.runId, value: result.run.runId },
            ]} />
          </section>
        )}
      </div>
      {tool.available && (
        <>
          <h3>{t.trailTitle}</h3>
          <DataTable caption={t.trailTable(text.name)} columns={trailColumns} rows={rows} rowKey={(row) => row.id} empty={truncated ? t.trailNotAmongShown : t.trailEmpty} />
        </>
      )}
    </Card>
  );
}

/**
 * MI-ALATI-WEB: the network engineer's (and the faculty administrator's) audited tools and their trail. States:
 * loading, not offered, refused, unavailable with a retry, the tools. A run waits for the confirmation in a
 * dialog, then for the server; only a finished run the server confirmed is shown, and the trail is read again.
 */
export default function ToolsPage({ source = serverToolsSource }: { source?: ToolsSource }) {
  const { role } = useHost();
  const region = useRegion("hr");
  const [view, setView] = useState<ToolsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<ToolEntry | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | undefined>(undefined);
  const [results, setResults] = useState<Partial<Record<ToolId, RunData>>>({});

  useEffect(() => {
    let active = true;
    void source.list().then((result) => { if (active) setView(result); }, () => { if (active) setView({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [source, attempt]);

  // After a run the trail is read again in place; a failed re-read keeps what is shown.
  const refreshTrail = useCallback(() => {
    void source.list().then((result) => { if (result.kind === "ready") setView(result); }, () => undefined);
  }, [source]);

  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };
  const close = () => { if (!running) { setPending(null); setRunError(undefined); } };
  const confirm = async () => {
    if (pending === null || running) return;
    setRunning(true);
    setRunError(undefined);
    const answer = await source.run(pending.tool).catch(() => ({ kind: "unconfirmed" as const }));
    setRunning(false);
    if (answer.kind === "confirmed") {
      setResults((all) => ({ ...all, [answer.data.run.tool]: answer.data }));
      setPending(null);
    } else {
      setRunError(answer.kind === "refused" ? t.refused[answer.reason] : t.unconfirmed);
    }
    // A confirmed run and a failed one (503) are both in the server's trail.
    if (answer.kind === "confirmed" || (answer.kind === "refused" && answer.reason === "failed")) refreshTrail();
  };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-tools">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.listTitle} level={2} busy />}
        {view.kind === "not_offered" && <Notice>{t.notOffered}</Notice>}
        {view.kind === "forbidden" && <Card title={t.listTitle} level={2} error={t.forbidden} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.listTitle} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            {view.data.tools.map((tool) => (
              <ToolCard key={tool.tool} tool={tool} runs={view.data.runs.filter((run) => run.tool === tool.tool)} truncated={view.data.truncated}
                stamp={region} result={results[tool.tool]} onAsk={(next) => { setRunError(undefined); setPending(next); }} />
            ))}
            {view.data.truncated && <p>{t.trailTruncated}</p>}
          </>
        )}
      </PageFrame>
      {pending !== null && (
        <Dialog open title={t.confirmTitle(t.tools[pending.tool].name)} onClose={close} dismissible={!running} error={runError}
          actions={(
            <>
              <Button tone="quiet" onClick={close} disabled={running}>{t.cancel}</Button>
              <Button tone="primary" onClick={() => { void confirm(); }} busy={running} busyLabel={t.running}>{t.tools[pending.tool].run}</Button>
            </>
          )}>
          <p>{t.tools[pending.tool].what}</p>
          {pending.kind === "repair" && <p>{t.confirmChanges}</p>}
          <p>{t.confirmLog}</p>
        </Dialog>
      )}
    </section>
  );
}
