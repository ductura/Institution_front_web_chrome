"use client";

import { ActionRow, Button, Card, DataTable, Dialog, KeyValueList, Notice, PageFrame, StatusMark, TextArea, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { appSwitchMessages as t } from "./messages.hr";
import { serverSwitchSource, type AppRunState, type SwitchData, type SwitchSource, type SwitchState } from "./read";
import { applyChange, changeRows, checkDraft, MESSAGE_MAX, opposite, REASON_MAX, when, type ChangeRow } from "./view";

const changeColumns: DataTableColumn<ChangeRow>[] = [
  { id: "changedAt", header: t.columns.changedAt, cell: (row) => row.changedAt, rowHeader: true },
  { id: "state", header: t.columns.state, cell: (row) => row.state },
  { id: "reason", header: t.columns.reason, cell: (row) => row.reason },
  { id: "message", header: t.columns.message, cell: (row) => row.message },
  { id: "actor", header: t.columns.actor, cell: (row) => row.actor },
];

/** The switch as it stands: the state in words with its mark, the users' message and when it last changed. */
function Current({ data, onAsk }: { data: SwitchData; onAsk: (target: AppRunState) => void }) {
  const { state, message, changedAt } = data.current;
  const target = opposite(state);
  return (
    <Card title={t.currentTitle} level={2}>
      <div data-e2="app-switch-state" data-state={state}>
        <KeyValueList items={[
          { id: "state", label: t.labels.state, value: <><StatusMark status={state === "running" ? "ok" : "down"} /> {t.states[state]}</> },
          { id: "message", label: t.labels.message, value: message ?? t.noMessage },
          { id: "changedAt", label: t.labels.changedAt, value: when(changedAt) },
        ]} />
      </div>
      <ActionRow>
        <Button tone={target === "stopped" ? "secondary" : "primary"} onClick={() => onAsk(target)}>
          {target === "stopped" ? t.actions.stop : t.actions.start}
        </Button>
      </ActionRow>
    </Card>
  );
}

/**
 * OPER-PREKIDAC: the operator's one switch for the whole system (Daniel 10. 12.). States: loading, refused,
 * unavailable with a retry, the switch and its newest changes. A change waits for the reason and the
 * confirmation in a dialog, then for the server; only a change the server confirmed is shown as done, and the
 * switch is read again after every answer, so what is shown is what the server keeps.
 */
export default function AppSwitchPage({ source = serverSwitchSource }: { source?: SwitchSource }) {
  const { role } = useHost();
  const [view, setView] = useState<SwitchState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [target, setTarget] = useState<AppRunState | null>(null);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ reason?: string; message?: string }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | undefined>(undefined);
  // A read again after an answer that failed: what is shown may be old, so the page says so and offers a read.
  const [stale, setStale] = useState(false);

  // Every read and every change takes the next turn; an answer counts only while its turn is the newest, so a read
  // that a later change or read overtook (stop, then start before the first read is back) never shows an old state.
  const turn = useRef(0);

  useEffect(() => {
    let active = true;
    const mine = ++turn.current;
    const current = () => active && turn.current === mine;
    void source.read().then((result) => { if (current()) setView(result); }, () => { if (current()) setView({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [source, attempt]);

  // After an answer the switch is read again in place; a failed re-read keeps what is shown and says it may be old.
  const reread = useCallback(() => {
    const mine = ++turn.current;
    void source.read().then(
      (result) => {
        if (turn.current !== mine) return;
        if (result.kind === "ready") { setView(result); setStale(false); } else setStale(true);
      },
      () => { if (turn.current === mine) setStale(true); },
    );
  }, [source]);

  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };
  const ask = (next: AppRunState) => {
    setTarget(next); setReason(""); setMessage(""); setFieldErrors({}); setSaveError(undefined); setDone(undefined);
  };
  const close = () => { if (!saving) { setTarget(null); setSaveError(undefined); } };
  const confirm = async () => {
    if (target === null || saving) return;
    const checked = checkDraft(target, { reason, message });
    if (checked.kind === "invalid") {
      setFieldErrors({ reason: checked.reason, message: checked.message });
      return;
    }
    setFieldErrors({});
    // A read still on its way began before this change: its answer is old now.
    turn.current += 1;
    setSaving(true);
    setSaveError(undefined);
    const answer = await source.flip(checked.request).catch(() => ({ kind: "unconfirmed" as const }));
    setSaving(false);
    if (answer.kind === "confirmed") {
      // The confirmed change is the state now, whether or not the read after it succeeds.
      const change = answer.change;
      setView((shown) => (shown.kind === "ready" ? { kind: "ready", data: applyChange(shown.data, change) } : shown));
      setTarget(null);
      setDone(t.saved[change.state]);
    } else {
      setSaveError(answer.kind === "refused" ? t.refused[answer.reason] : t.unconfirmed);
    }
    reread();
  };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-app-switch">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.currentTitle} level={2} busy />}
        {view.kind === "forbidden" && <Card title={t.currentTitle} level={2} error={t.forbidden} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.currentTitle} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            <div role="status" aria-live="polite">{done !== undefined && <Notice>{done}</Notice>}</div>
            {stale && (
              <>
                <Notice tone="warn">{t.stale}</Notice>
                <Button onClick={reread}>{t.reread}</Button>
              </>
            )}
            <Current data={view.data} onAsk={ask} />
            <Card title={t.changesTitle} level={2}>
              <DataTable caption={t.changesTable} columns={changeColumns} rows={changeRows(view.data.changes)} rowKey={(row) => row.id} empty={t.changesEmpty} />
            </Card>
          </>
        )}
      </PageFrame>
      {target !== null && (
        <Dialog open title={target === "stopped" ? t.dialog.stopTitle : t.dialog.startTitle} onClose={close} dismissible={!saving} error={saveError}
          actions={(
            <>
              <Button tone="quiet" onClick={close} disabled={saving}>{t.dialog.cancel}</Button>
              <Button tone="primary" onClick={() => { void confirm(); }} busy={saving} busyLabel={t.dialog.saving}>
                {target === "stopped" ? t.actions.stop : t.actions.start}
              </Button>
            </>
          )}>
          <p>{target === "stopped" ? t.dialog.stopBody : t.dialog.startBody}</p>
          <p>{t.dialog.log}</p>
          <TextArea label={t.dialog.reasonLabel} hint={t.dialog.reasonHint} error={fieldErrors.reason} value={reason} required
            maxLength={REASON_MAX} busy={saving} onChange={(event) => setReason(event.target.value)} data-e2="app-switch-reason" />
          {target === "stopped" && (
            <TextArea label={t.dialog.messageLabel} hint={t.dialog.messageHint} error={fieldErrors.message} value={message}
              maxLength={MESSAGE_MAX} busy={saving} onChange={(event) => setMessage(event.target.value)} data-e2="app-switch-message" />
          )}
        </Dialog>
      )}
    </section>
  );
}
