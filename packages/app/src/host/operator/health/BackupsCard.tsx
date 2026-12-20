"use client";

import { Button, Card, DataTable, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { backupView, type BackupRow } from "./backups";
import styles from "./HealthPage.module.css";
import { healthMessages } from "./messages.hr";
import { readBackups, type BackupsState } from "./read";

const t = healthMessages.backups;

const columns: DataTableColumn<BackupRow>[] = [
  { id: "label", header: t.measure, cell: (row) => row.label, rowHeader: true },
  {
    id: "value",
    header: t.value,
    cell: (row) =>
      row.tone ? (
        <span className={styles.tone} data-tone={row.tone}>
          <span className={styles.mark} aria-hidden="true">{row.tone === "ok" ? "✓" : "!"}</span>
          {row.value}
        </span>
      ) : (
        row.value
      ),
  },
];

/**
 * NF-O-KOPIJE-WEB: the last copy and the last restore test, with a warning when the copy is older than expected.
 * DIZ-STANJE-ISKRENO: on Stanje sustava the page's one "Osvježi stanje" mounts the card again, which reads the copies
 * again, so there (`ownRetry={false}`) the card shows no second "Pokušajte ponovno" of its own.
 */
export default function BackupsCard({ ownRetry = true }: { ownRetry?: boolean } = {}) {
  const [state, setState] = useState<BackupsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readBackups().then((result) => { if (active) setState(result); });
    return () => { active = false; };
  }, [attempt]);
  const retry = () => { setState({ kind: "loading" }); setAttempt((n) => n + 1); };

  if (state.kind === "loading") return <Card title={t.title} level={2} busy />;
  if (state.kind === "denied") return <Card title={t.title} level={2} error={t.denied} />;
  if (state.kind === "unavailable") {
    return (
      <>
        <Card title={t.title} level={2} error={t.unavailable} />
        {ownRetry && <Button onClick={retry}>{t.retry}</Button>}
      </>
    );
  }
  const view = backupView(state.data, new Date());
  return (
    <Card title={t.title} level={2}>
      {view.empty ? (
        <p role="status" className={styles.line}>{t.empty}</p>
      ) : (
        <>
          {view.warnings.map((w) => (
            <p key={w} role="status" className={styles.line}>
              <span className={styles.tone} data-tone="bad"><span className={styles.mark} aria-hidden="true">!</span>{w}</span>
            </p>
          ))}
          <DataTable caption={t.table} columns={columns} rows={view.rows} rowKey={(row) => row.id} empty={t.empty} />
        </>
      )}
    </Card>
  );
}
