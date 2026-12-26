"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Milestones } from "./made/Milestones";
import { sessionAt, sessionDate } from "./model";
import { readCurrentDeclaration, type DeclarationTarget } from "./current-declaration";
import { essentialsMessages as m } from "./essentials.messages.hr";
import styles from "./Essentials.module.css";

export type CurrentWork = { target: DeclarationTarget; current: () => boolean };
type Read = Awaited<ReturnType<typeof readCurrentDeclaration>>;

// Bound only to the current submission. A historic cut may share its revision
// with another attempt, so never use that revision to choose a declaration.
function Declaration({ target, current }: CurrentWork) {
  const [status, setStatus] = useState<Read | "loading" | null>(null);
  const live = useRef(false);
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const toggle = async () => {
    if (status === "loading" || !current()) return;
    if (status && status !== "unavailable") { setStatus(null); return; }
    setStatus("loading");
    const active = () => live.current && current();
    const answer = await readCurrentDeclaration(target, active).catch(() => "unavailable" as const);
    if (active()) setStatus(answer);
  };
  return <>
    <p>{m.declaration}</p>
    <button type="button" className="btn secondary" aria-disabled={status === "loading"}
      aria-expanded={status !== null} onClick={toggle}>
      {status === "unavailable" ? m.retry : status === null || status === "loading" ? m.read : m.hide}
    </button>
    <p role="status">{status && m[status]}</p>
  </>;
}

export function Essentials({ work, ...props }: ComponentProps<typeof Milestones> & { work?: CurrentWork | undefined }) {
  const [open, setOpen] = useState(false);
  const { player, spans, onOpen, sent } = props;
  if (!player.total) return null;
  const edge = (label: string, index: number) => {
    const span = sessionAt(spans, index);
    return <button type="button" onClick={event => onOpen(event.currentTarget, index)}>
      {label}{span && <span>{m.session(span.number)}<br />{sessionDate(span.startedAt)}</span>}
    </button>;
  };
  return <details className={styles.brief} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{m.title}</summary>
    {open && <>
      {player.entries.some(entry => entry.entry === "gap") && <p>{m.gap}</p>}
      <div className={styles.edges}>
        {edge(m.first, 1)}
        {player.total > 1 && edge(m.last, player.total)}
      </div>
      <Milestones {...props} />
      {work && sent.has(player.total) && <Declaration key={JSON.stringify(work.target)} {...work} />}
    </>}
  </details>;
}
