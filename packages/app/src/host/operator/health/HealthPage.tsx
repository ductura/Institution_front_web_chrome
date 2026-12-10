"use client";

import { Button, Card, DataTable, PageFrame, type DataTableColumn } from "@ductura/ui";
import pageStyles from "../operator-page.module.css";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import { healthMessages as t } from "./messages.hr";
import { readSystemHealth, type HealthState } from "./read";
import styles from "./HealthPage.module.css";
import { versionWarnings } from "./versions";
import { healthRows, isDegraded, type HealthRow, type HealthTone } from "./view";

/** The word with its mark, light blue when fine and red when not; the mark is decoration, the word carries the state. */
function Toned({ tone, children }: { tone: HealthTone; children: string }) {
  return (
    <span className={styles.tone} data-tone={tone}>
      <span className={styles.mark} aria-hidden="true">{tone === "ok" ? "✓" : "!"}</span>
      {children}
    </span>
  );
}

const columns: DataTableColumn<HealthRow>[] = [
  { id: "label", header: t.measure, cell: (row) => row.label, rowHeader: true },
  { id: "value", header: t.value, cell: (row) => (row.tone ? <Toned tone={row.tone}>{row.value}</Toned> : row.value) },
];

/** F4-PM2-R16: the state of the server for the operator. States: loading, error with a retry, not ready, the facts. */
export default function HealthPage() {
  const { role } = useHost();
  const [view, setView] = useState<HealthState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readSystemHealth().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="health">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.serviceTitle} level={2} busy />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.serviceTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            {view.data.notReady !== null && <p role="alert" className={styles.line}><Toned tone="bad">{view.data.notReady === "draining" ? t.draining : t.notReady}</Toned></p>}
            {view.data.notReady === null && isDegraded(view.data) && <p role="status" className={styles.line}><Toned tone="bad">{t.states.degraded}</Toned></p>}
            {versionWarnings(view.data.health).map((w) => <p key={w} role="status" className={styles.line}><Toned tone="bad">{t.versionWarnings[w]}</Toned></p>)}
            <Card title={t.readyTitle} level={2}>
              <DataTable caption={t.table} columns={columns} rows={healthRows(view.data)} rowKey={(row) => row.id} empty={t.unavailable} />
            </Card>
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
      </PageFrame>
    </section>
  );
}
