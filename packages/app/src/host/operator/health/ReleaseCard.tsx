"use client";

import { Button, Card, DataTable, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import styles from "./HealthPage.module.css";
import { healthMessages } from "./messages.hr";
import { readRelease, type ReleaseState } from "./read";
import { releaseView, type ReleaseRow } from "./release";

const t = healthMessages.release;

const columns: DataTableColumn<ReleaseRow>[] = [
  { id: "label", header: t.measure, cell: (row) => row.label, rowHeader: true },
  { id: "value", header: t.value, cell: (row) => row.value },
];

/** OPR-VER-1: "Što je novo", the release the server runs (tag, commit, build time). States: loading, denied, error, empty, facts.
 * On Stanje sustava (`ownRetry={false}`) the page's one "Osvježi stanje" reads again, as for the backups. */
export default function ReleaseCard({ ownRetry = true }: { ownRetry?: boolean } = {}) {
  const [state, setState] = useState<ReleaseState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readRelease().then((result) => { if (active) setState(result); });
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
  const view = releaseView(state.data);
  return (
    <Card title={t.title} level={2}>
      {view.empty && <p role="status" className={styles.line}>{t.empty}</p>}
      <DataTable caption={t.table} columns={columns} rows={view.rows} rowKey={(row) => row.id} empty={t.empty} />
      <p className={styles.line}>{t.note}</p>
    </Card>
  );
}
