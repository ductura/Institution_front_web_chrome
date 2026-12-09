"use client";

import { ActionRow, Button, Card, Dialog, KeyValueList, Notice, PageFrame, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { ACTION_LOG } from "../paths";
import { jobIdOf, type ToolEntry, type ToolId, type ToolRun } from "./contract";
import { toolsMessages as t } from "./messages.hr";
import { serverToolsSource, type ToolsSource, type ToolsState } from "./read";
import { resultRows } from "./view";

type Pending = { readonly tool: ToolEntry; readonly targetId: string | null };

/** One tool: what it does, whether it changes anything, its job field when it needs one, its button and its last result. */
function ToolCard({ tool, result, onAsk, logHref }: { tool: ToolEntry; result: ToolRun | undefined; onAsk: (pending: Pending) => void; logHref: string | null }) {
  const text = t.tools[tool.id];
  const [jobId, setJobId] = useState("");
  const [invalid, setInvalid] = useState(false);
  const ask = () => {
    if (tool.target === "none") return onAsk({ tool, targetId: null });
    const target = jobIdOf(jobId);
    setInvalid(target === null);
    if (target !== null) onAsk({ tool, targetId: target });
  };
  return (
    <Card title={text.name} level={2}>
      <p>{text.what}</p>
      <p>{tool.changesState ? t.changesState : t.readOnly}</p>
      {tool.target === "job" && (
        <TextField label={t.jobId} hint={t.jobIdHint} value={jobId} invalid={invalid} error={invalid ? t.jobIdInvalid : undefined}
          onChange={(event) => { setJobId(event.target.value); setInvalid(false); }} autoComplete="off" spellCheck={false} />
      )}
      <ActionRow><Button tone={tool.changesState ? "primary" : "secondary"} onClick={ask}>{text.run}</Button></ActionRow>
      <div role="status" aria-live="polite">
        {result !== undefined && (
          <section aria-label={`${t.resultTitle}: ${text.name}`} data-e2="tool-result" data-outcome={result.outcome}>
            <h3>{t.resultTitle}</h3>
            <KeyValueList items={resultRows(result)} />
            {logHref !== null && <p><a href={logHref}>{t.openLog}</a></p>}
          </section>
        )}
      </div>
    </Card>
  );
}

/**
 * MI-ALATI-WEB: the network engineer's (and the faculty administrator's) audited tools. States: loading, not
 * offered, refused, unavailable with a retry, the tools. A run waits for the confirmation in a dialog, then for
 * the server; only a run the server confirmed is shown, with its entry in the log of actions.
 */
export default function ToolsPage({ source = serverToolsSource }: { source?: ToolsSource }) {
  const { base, role } = useHost();
  const [view, setView] = useState<ToolsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | undefined>(undefined);
  const [results, setResults] = useState<Partial<Record<ToolId, ToolRun>>>({});

  useEffect(() => {
    let active = true;
    void source.list().then((result) => { if (active) setView(result); }, () => { if (active) setView({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [source, attempt]);

  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };
  const close = () => { if (!running) { setPending(null); setRunError(undefined); } };
  const confirm = async () => {
    if (pending === null || running) return;
    setRunning(true);
    setRunError(undefined);
    const answer = await source.run(pending.tool.id, pending.targetId).catch(() => ({ kind: "unconfirmed" as const }));
    setRunning(false);
    if (answer.kind === "confirmed") {
      setResults((all) => ({ ...all, [answer.run.toolId]: answer.run }));
      setPending(null);
      return;
    }
    setRunError(answer.kind === "refused" ? t.refused[answer.reason] : t.unconfirmed);
  };
  // The log of actions is the faculty administrator's page; the network engineer gets the entry's ID only.
  const logHref = role === "admin" ? appHref(base, ACTION_LOG) : null;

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
        {view.kind === "ready" && view.tools.length === 0 && <Card title={t.listTitle} level={2} empty={t.empty} />}
        {view.kind === "ready" && view.tools.map((tool) => (
          <ToolCard key={tool.id} tool={tool} result={results[tool.id]} onAsk={(next) => { setRunError(undefined); setPending(next); }} logHref={logHref} />
        ))}
      </PageFrame>
      {pending !== null && (
        <Dialog open title={t.confirmTitle(t.tools[pending.tool.id].name)} onClose={close} dismissible={!running} error={runError}
          actions={(
            <>
              <Button tone="quiet" onClick={close} disabled={running}>{t.cancel}</Button>
              <Button tone="primary" onClick={() => { void confirm(); }} busy={running} busyLabel={t.running}>{t.tools[pending.tool.id].run}</Button>
            </>
          )}>
          <p>{t.tools[pending.tool.id].what}</p>
          {pending.targetId !== null && <p>{t.confirmTarget(pending.targetId)}</p>}
          {pending.tool.changesState && <p>{t.confirmChanges}</p>}
          <p>{t.confirmLog}</p>
        </Dialog>
      )}
    </section>
  );
}
