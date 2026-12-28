"use client";

import { Button, Card, Details, Dialog, ListRow, ListRows, Notice, PageFrame } from "@ductura/ui";
import { useCallback, useEffect, useId, useState } from "react";

import { useHost } from "../../context";
import type { Stamp } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import pageStyles from "../operator-page.module.css";
import type { RunData, ToolEntry, ToolId, ToolRun } from "./contract";
import { toolsMessages as t } from "./messages.hr";
import { serverToolsSource, type ToolsSource, type ToolsState } from "./read";
import styles from "./ToolsPage.module.css";
import { resultRows, trailRow } from "./view";

type SectionProps = {
  tool: ToolEntry;
  /** This tool's runs of the trail, newest first. */
  runs: readonly ToolRun[];
  truncated: boolean;
  stamp: Stamp;
  result: RunData | undefined;
  onAsk: (tool: ToolEntry) => void;
};

/**
 * One tool as a section of flat rows: what it does, whether it changes anything with its button (or why it cannot
 * run), its last run with the outcome in words, the result just confirmed, and its own trail. A tool the server
 * cannot run has no trail.
 */
function ToolSection({ tool, runs, truncated, stamp, result, onAsk }: SectionProps) {
  const text = t.tools[tool.tool];
  const marker = "tool-" + tool.tool.replaceAll("_", "-");
  const rows = runs.map((run) => trailRow(run, stamp));
  const last = rows[0];
  const id = useId();
  return (
    <section className={styles.tool} aria-labelledby={id} data-e2="tool-section" data-appearance-block={marker} data-appearance-element={marker}>
      <h2 data-appearance-element={marker + "-heading"} id={id} className={styles.heading}>{text.name}</h2>
      <p className={styles.what}>{text.what}</p>
      <ListRows label={`${text.name}: ${t.toolRows}`}>
        {!tool.available ? <ListRow name={t.kinds[tool.kind]} status={<span className={styles.word}>{t.notRunnable}</span>} />
          : tool.allowed === false ? <ListRow name={t.kinds[tool.kind]} status={<span className={styles.word}>{t.refused.forbidden}</span>} />
            : <ListRow name={t.kinds[tool.kind]} action={<Button tone="secondary" onClick={() => onAsk(tool)}>{text.run}</Button>} />}
        {last !== undefined && result === undefined && <ListRow name={t.lastRun} status={<span className={styles.value}>{last.started}</span>} />}
        {last !== undefined && result === undefined && <ListRow name={t.columns.outcome} status={<span className={styles.word}>{last.outcome}</span>} />}
      </ListRows>
      <div role="status" aria-live="polite">
        {result !== undefined && (
          <section className={styles.result} aria-label={`${t.resultTitle}: ${text.name}`} data-e2="tool-result" data-outcome={result.run.outcome ?? undefined}>
            <h3 className={styles.subheading}>{t.resultTitle}</h3>
            <ListRows label={`${t.resultTitle}: ${text.name}`}>
              {[
                { id: "outcome", label: t.columns.outcome, value: result.run.outcome === null ? t.outcomes.open : t.outcomes[result.run.outcome] },
                ...resultRows(result.result),
              ].map((row) => <ListRow key={row.id} name={row.label} status={<span className={styles.value}>{row.value}</span>} />)}
            </ListRows>
            <Details className={styles.disclosure} summary={t.details}>
              <p className={styles.fact}>{t.columns.runId}: {result.run.runId}</p>
            </Details>
          </section>
        )}
      </div>
      {tool.available && (
        <>
          <h3 className={styles.subheading}>{t.trailTitle}</h3>
          {rows.length === 0 ? <p className={styles.empty}>{truncated ? t.trailNotAmongShown : t.trailEmpty}</p> : (
            <ListRows label={t.trailTable(text.name)}>
              {rows.map((row) => (
                <ListRow key={row.id} name={row.started}
                  meta={(
                    <>
                      <span className={styles.fact}>{t.columns.count}: {row.count}</span>
                      <Details className={styles.disclosure} summary={t.details}>
                        <p className={styles.fact}>{t.columns.actor}: {row.actor}</p>
                        <p className={styles.fact}>{t.columns.runId}: {row.id}</p>
                      </Details>
                    </>
                  )}
                  status={<span className={styles.word}>{row.outcome}</span>} />
              ))}
            </ListRows>
          )}
        </>
      )}
    </section>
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
              <ToolSection key={tool.tool} tool={tool} runs={view.data.runs.filter((run) => run.tool === tool.tool)} truncated={view.data.truncated}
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
