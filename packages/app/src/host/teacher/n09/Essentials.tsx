"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { LinkArrow } from "@ductura/ui";
import type { ReplaySession } from "@/client/replay";
import { StoryBrief } from "./Story";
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
  return <div className={styles.row}>
    <button type="button" aria-disabled={status === "loading"} aria-expanded={status !== null} onClick={toggle}>
      <strong>{m.declarationShort}</strong>
      <em>{status === "unavailable" ? m.retry : status === null || status === "loading" ? m.open : m.close}<LinkArrow /></em>
    </button>
    <p role="status">{status && m[status]}</p>
  </div>;
}

export function Essentials({ work, sessions, ...props }: ComponentProps<typeof Milestones> & { work?: CurrentWork | undefined; sessions: readonly ReplaySession[] }) {
  const { player, spans, onOpen, sent } = props;
  if (!player.total) return null;
  const edge = (label: string, index: number) => {
    const span = sessionAt(spans, index);
    return <li><button type="button" onClick={event => onOpen(event.currentTarget, index)}>
      <strong>{label}</strong>{span && <span>{sessionDate(span.startedAt)}, {m.session(span.number).toLowerCase()}</span>}<em>{m.open}<LinkArrow /></em>
    </button></li>;
  };
  return <section className={styles.brief} aria-label={m.title}>
    {player.entries.some(entry => entry.entry === "gap") && <p>{m.gap}</p>}
    <StoryBrief player={player} sessions={sessions} title={m.story} onOpen={(button, first) => onOpen(button, first)}>
      <ol className={styles.edges}>
        {edge(m.first, 1)}
        {player.total > 1 && edge(m.last, player.total)}
      </ol>
    </StoryBrief>
    <Milestones {...props} />
    {work && sent.has(player.total) && <Declaration key={JSON.stringify(work.target)} {...work} />}
  </section>;
}
