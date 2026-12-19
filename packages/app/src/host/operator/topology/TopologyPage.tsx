"use client";

import { Button, PageFrame } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { readSystemHealth, type HealthState } from "../health/read";
import pageStyles from "../operator-page.module.css";
import { BOARD, needsText, topologyModel, type TopoModel, type TopoNode } from "./model";
import { topologyPageMessages as t } from "./pageMessages.hr";
import styles from "./TopologyPage.module.css";

const byId = (model: TopoModel) => (id: string) => model.nodes.find((n) => n.id === id)?.label ?? id;

/** A line from the right edge of one node to the left edge of the other (or straight down when they share a column). */
function edgePath(from: TopoNode, to: TopoNode): string {
  const x1 = from.x + BOARD.nodeWidth;
  const y1 = from.y + BOARD.nodeHeight / 2;
  const x2 = to.x;
  const y2 = to.y + BOARD.nodeHeight / 2;
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
}

/** The drawing: decoration for the pointer, hidden from assistive technology and the tab order; the list is the same data. */
function Diagram({ model, base }: { model: TopoModel; base: string }) {
  const node = (id: string) => model.nodes.find((n) => n.id === id) as TopoNode;
  return (
    <svg className={styles.diagram} viewBox={`0 0 ${BOARD.width} ${BOARD.height}`} aria-hidden="true" focusable="false" data-e2="topology-diagram">
      {model.edges.map((e) => <path key={`${e.from}-${e.to}`} className={styles.edge} d={edgePath(node(e.from), node(e.to))} />)}
      {model.nodes.map((n) => (
        <a key={n.id} href={appHref(base, n.path)} tabIndex={-1} className={styles.node} data-state={n.state} data-e2={`topology-node-${n.id}`}>
          <rect x={n.x} y={n.y} width={BOARD.nodeWidth} height={BOARD.nodeHeight} rx="8" />
          <text className={styles.nodeName} x={n.x + 14} y={n.y + 20}>{n.label}</text>
          <text className={styles.nodeState} x={n.x + 14} y={n.y + 38}>{n.mark} {n.word}</text>
        </a>
      ))}
    </svg>
  );
}

function NodeList({ model, base }: { model: TopoModel; base: string }) {
  const label = byId(model);
  return (
    <ul className={styles.list} aria-label={t.listLabel} data-e2="topology-list">
      {model.nodes.map((n) => (
        <li key={n.id} className={styles.row} data-state={n.state}>
          <a className={styles.link} href={appHref(base, n.path)} aria-label={`${n.label}: ${n.word}. ${t.open.replace("{target}", n.target)}`}>{n.label}</a>
          <span className={styles.state}>
            <span className={styles.mark} aria-hidden="true">{n.mark}</span>
            {n.word}
          </span>
          <span className={styles.needs}>{needsText(n, label)}</span>
        </li>
      ))}
    </ul>
  );
}

/** OPR-TOP-1: the system as a diagram (browser, API, database, storage, e-mail, AAI, background jobs) coloured by state, with the same facts as a list. */
export default function TopologyPage() {
  const { role, base } = useHost();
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
        {view.kind === "loading" && <p role="status" className={styles.line}>{t.loading}</p>}
        {view.kind === "unavailable" && (
          <>
            <p role="alert" className={styles.line}>{t.unavailable}</p>
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && <TopologyBody data={view.data} base={base} retry={retry} />}
      </PageFrame>
    </section>
  );
}

function TopologyBody({ data, base, retry }: { data: Parameters<typeof topologyModel>[0]; base: string; retry: () => void }) {
  const model = topologyModel(data);
  return (
    <>
      <figure className={styles.figure}>
        <Diagram model={model} base={base} />
        <figcaption className={styles.caption}>{t.diagram}</figcaption>
      </figure>
      <h2 className={styles.heading}>{t.listTitle}</h2>
      <NodeList model={model} base={base} />
      <div><Button tone="secondary" onClick={retry}>{t.refresh}</Button></div>
    </>
  );
}
