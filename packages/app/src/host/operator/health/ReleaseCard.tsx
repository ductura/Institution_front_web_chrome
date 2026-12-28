"use client";

import { Button, Card, ListRow, ListRows } from "@ductura/ui";
import { useEffect, useState } from "react";

import styles from "./HealthPage.module.css";
import { healthMessages } from "./messages.hr";
import { readRelease, type ReleaseState } from "./read";
import { releaseView } from "./release";

const t = healthMessages.release;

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
      <ListRows label={t.table}>
        {view.rows.map((row) => <ListRow key={row.id} name={row.label} meta={row.value} />)}
      </ListRows>
      <p data-appearance-field="release-note" data-appearance-label="Napomena uz izdanje" className={styles.line}>{t.note}</p>
    </Card>
  );
}
