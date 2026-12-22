"use client";

import { Button, Card, DataTable, Notice, PageFrame, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { editorRepairMessages as t } from "./messages.hr";
import { serverRepairSource, type RepairSource, type RepairState } from "./read";
import { applyChoice, rows, type Row } from "./view";

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/**
 * LM-POPRAVI-ADMIN-WEB-LOGIKA: the application administrator's switch of Lekta's repair in the editor, per
 * faculty, off by default. A change is shown as done only after the server's 204; the list is read again after
 * every answer, so what is shown is what the server keeps. Logic only: the look is the design studio's.
 */
export default function EditorRepairPage({ source = serverRepairSource }: { source?: RepairSource }) {
  const { role } = useHost();
  const [view, setView] = useState<RepairState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [stale, setStale] = useState(false);
  const turn = useRef(0);

  useEffect(() => {
    let active = true;
    const mine = ++turn.current;
    void source.read().then((r) => { if (active && turn.current === mine) setView(r); }, () => { if (active && turn.current === mine) setView({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [source, attempt]);

  const reread = useCallback(() => {
    const mine = ++turn.current;
    void source.read().then(
      (r) => { if (turn.current !== mine) return; if (r.kind === "ready") { setView(r); setStale(false); } else setStale(true); },
      () => { if (turn.current === mine) setStale(true); },
    );
  }, [source]);

  const choose = async (row: Row) => {
    if (busy !== null) return;
    const enabled = !row.enabled;
    turn.current += 1;
    setBusy(row.id);
    setMessage(null);
    const answer = await source.set(row.id, enabled).catch(() => ({ kind: "unconfirmed" as const }));
    setBusy(null);
    if (answer.kind === "confirmed") {
      setView((shown) => (shown.kind === "ready" ? { kind: "ready", faculties: applyChoice(shown.faculties, row.id, enabled, new Date().toISOString()) } : shown));
      setMessage({ tone: "ok", text: fill(enabled ? t.saved.on : t.saved.off, { name: row.faculty }) });
    } else {
      setMessage({ tone: "warn", text: answer.kind === "refused" ? t.refused[answer.reason] : t.unconfirmed });
    }
    reread();
  };

  const columns: DataTableColumn<Row>[] = [
    { id: "faculty", header: t.columns.faculty, cell: (row) => row.faculty, rowHeader: true },
    { id: "state", header: t.columns.state, cell: (row) => <span data-e2="editor-repair-state" data-enabled={row.enabled}>{row.state}</span> },
    { id: "changedAt", header: t.columns.changedAt, cell: (row) => row.changedAt },
    {
      id: "action", header: t.columns.action,
      cell: (row) => {
        const action = row.enabled ? t.actions.disable : t.actions.enable;
        return (
          <Button tone={row.enabled ? "secondary" : "primary"} busy={busy === row.id} disabled={busy !== null && busy !== row.id}
            aria-label={fill(t.actionFor, { action, name: row.faculty })} onClick={() => { void choose(row); }}>{action}</Button>
        );
      },
    },
  ];

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-editor-repair">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.title} level={2} busy />}
        {(view.kind === "forbidden" || view.kind === "signedOut") && <Card title={t.title} level={2} error={t.forbidden} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            <div role="status" aria-live="polite">{message?.tone === "ok" && <Notice>{message.text}</Notice>}</div>
            <div role="alert">{message?.tone === "warn" && <Notice tone="warn">{message.text}</Notice>}</div>
            {stale && (<><Notice tone="warn">{t.stale}</Notice><Button onClick={reread}>{t.reread}</Button></>)}
            <Card title={t.title} level={2}>
              <DataTable caption={t.tableCaption} columns={columns} rows={rows(view.faculties)} rowKey={(row) => row.id} empty={t.empty} />
            </Card>
          </>
        )}
      </PageFrame>
    </section>
  );
}
