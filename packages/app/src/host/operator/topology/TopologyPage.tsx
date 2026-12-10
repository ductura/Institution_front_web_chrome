"use client";

import { Button, Card, DataTable, PageFrame, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import styles from "../health/HealthPage.module.css";
import { readSystemHealth, type HealthState } from "../health/read";
import { topologyMessages as t } from "./messages.hr";
import { dependsOnLabel, topologyNodes, type TopologyNode } from "./view";

function tone(n: TopologyNode): "ok" | "bad" | undefined {
  if (n.state === "ok") return "ok";
  return n.state === "unknown" || n.state === "nije_konfigurirano" ? undefined : "bad";
}

const columns: DataTableColumn<TopologyNode>[] = [
  { id: "label", header: t.component, cell: (n) => n.label, rowHeader: true },
  {
    id: "state",
    header: t.state,
    cell: (n) => {
      const tn = tone(n);
      return tn ? (
        <span className={styles.tone} data-tone={tn}>
          <span className={styles.mark} aria-hidden="true">{tn === "ok" ? "✓" : "!"}</span>
          {n.stateLabel}
        </span>
      ) : n.stateLabel;
    },
  },
  { id: "dependsOn", header: t.dependsOn, cell: dependsOnLabel },
];

/** MI-TOPOLOGIJA: components of the system and their state for the network engineer and the faculty administrator; reads the existing health probes only. */
export default function TopologyPage() {
  const { role } = useHost();
  const [view, setView] = useState<HealthState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readSystemHealth().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);
  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="topology">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.cardTitle} level={2} busy />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.cardTitle} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            {view.data.notReady !== null && <p role="alert" className={styles.line}>{view.data.notReady === "draining" ? t.draining : t.notReady}</p>}
            <Card title={t.cardTitle} level={2}>
              <DataTable caption={t.table} columns={columns} rows={topologyNodes(view.data)} rowKey={(n) => n.id} empty={t.unavailable} />
            </Card>
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
      </PageFrame>
    </section>
  );
}
