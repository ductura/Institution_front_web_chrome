"use client";

import { Button, Card } from "@ductura/ui";
import { useEffect, useState } from "react";

import { backupView } from "./backups";
import { FactRows, Toned } from "./Facts";
import styles from "./HealthPage.module.css";
import { healthMessages } from "./messages.hr";
import { readBackups, type BackupsState } from "./read";

const t = healthMessages.backups;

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
            <p key={w} role="status" className={styles.line}><Toned tone="bad">{w}</Toned></p>
          ))}
          <FactRows label={t.table} rows={view.rows} />
        </>
      )}
    </Card>
  );
}
