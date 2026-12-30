"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";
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
  const live = useRef<object | null>(null);
  const answerRef = useRef<HTMLParagraphElement>(null);
  const request = useRef<{ button: HTMLButtonElement; y: number } | null>(null);
  useLayoutEffect(() => {
    live.current = {};
    request.current = null;
    setStatus(null);
    // A cached page must not restore a declaration read under earlier permissions.
    const clear = () => {
      live.current = {};
      request.current = null;
      flushSync(() => setStatus(null));
    };
    const hide = () => { if (document.hidden) clear(); };
    window.addEventListener("pagehide", clear);
    document.addEventListener("visibilitychange", hide);
    return () => {
      live.current = null;
      window.removeEventListener("pagehide", clear);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [current]);
  // Reveal the answer only for a reader still waiting at the button. A late
  // response must not follow someone who has tabbed away or scrolled on.
  useLayoutEffect(() => {
    if (!status || status === "loading") return;
    const from = request.current;
    request.current = null;
    const answer = answerRef.current;
    if (from && document.activeElement === from.button && window.scrollY === from.y && answer?.getClientRects().length) {
      answer.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [status]);
  const toggle = async (button: HTMLButtonElement) => {
    if (document.hidden || !current()) { setStatus(null); return; }
    if (status === "loading") return;
    if (status && status !== "unavailable") { setStatus(null); return; }
    request.current = { button, y: window.scrollY };
    setStatus("loading");
    const view = live.current;
    const active = () => view !== null && live.current === view && current();
    const answer = await readCurrentDeclaration(target, active).catch(() => "unavailable" as const);
    if (active()) setStatus(answer);
  };
  const answer = status && (typeof status === "string" ? m[status]
    : m[status.use] + " " + (status.recorded === null ? m.countUnknown : m.recorded(status.recorded)));
  return <>
    <p>{m.declaration}</p>
    <button type="button" className="btn secondary" aria-disabled={status === "loading"}
      aria-expanded={status !== null} onClick={event => toggle(event.currentTarget)}>
      {status === "unavailable" ? m.retry : status === null || status === "loading" ? m.read : m.hide}
    </button>
    <p ref={answerRef} role="status">{answer}</p>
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
