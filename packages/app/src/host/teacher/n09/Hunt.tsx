"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { firstReport, follows, statesOf, type ReportedEvent } from "./narrowing";
import { narrowingMessages } from "./narrowing.messages.hr";
import { huntMessages as t } from "./hunt.messages.hr";
import styles from "./Hunt.module.css";

type Marks = { from: number; still: number | null; other: number | null };
const empty: Marks = { from: 0, still: null, other: null };

// R-42. A position belongs to the last observed state, but only until a break.
// A new independent run also starts when two consecutive states disagree.
function indexHistory(history: readonly ParagraphHistoryEntry[], total: number) {
  const states = statesOf(history, total);
  let run = 0;
  const runs = states.map((state, i) => {
    if (i > 0 && !follows(states[i - 1], state)) run++;
    return run;
  });
  const gaps = history.flatMap(entry => entry.entry === "gap" ? [entry.beforeIndex] : []);
  return { states, runs, gaps };
}

export function Hunt({ history, reports = [], ordinal, at, total, timeOf, onShow, onClose }: {
  reports?: readonly ReportedEvent[];
  history: readonly ParagraphHistoryEntry[]; ordinal: number | null; at: number; total: number;
  timeOf: (index: number) => string | null; onShow: (index: number) => void; onClose: () => void;
}) {
  const { states, runs, gaps } = useMemo(() => indexHistory(history, total), [history, total]);
  const [marks, setMarks] = useState(empty);
  const { still, other } = marks;
  const both = still !== null && other !== null;
  let lo = 0, hi = states.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (states[mid]!.index <= at) lo = mid + 1; else hi = mid;
  }
  const here = lo - 1;
  const missing = here < 0 || gaps.some(index => index > states[here]!.index && index <= at);
  const wrong = both && other <= still;
  const broken = both && runs[still] !== runs[other];
  const found = both && !broken && other - still === 1 ? states[other] : undefined;
  const report = found && firstReport(reports, marks.from, found.index);
  // Once the reader moves on, the result must not describe a different sheet.
  if (found && found.index !== at) setMarks(empty);
  const first = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const previous = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const area = panel.current;
    const wasResult = previous.current !== undefined;
    previous.current = found?.index;
    if (!area) return;
    if (found && area.scrollHeight > area.clientHeight) {
      area.scrollTop = 0;
      area.focus({ preventScroll: true });
      return;
    }
    // A move made from the slider must leave the focus there.
    if (wasResult && !found && document.activeElement !== document.body && !area.contains(document.activeElement)) return;
    (first.current?.disabled ? cancel : first).current?.focus();
  }, [found?.index]);

  const mark = (same: boolean) => {
    if (missing) return;
    const next = same ? { from: at, still: here, other } : { ...marks, other: here };
    if (next.still !== null && next.other !== null && next.other > next.still && runs[next.still] === runs[next.other]) {
      const to = next.other - next.still === 1 ? next.other : Math.floor((next.still + next.other) / 2);
      onShow(states[to]!.index);
    }
    setMarks(next);
  };
  const question = missing ? t.missing : wrong ? t.invalid : broken ? t.gap
    : both ? t.ask(ordinal, Math.ceil(Math.log2(other - still)))
      : still !== null ? t.later : other !== null ? t.earlier : t.initial(ordinal);
  return (
    <section ref={panel} tabIndex={found ? 0 : undefined} className={styles.hunt} aria-label={t.title} data-hunt=""
      onKeyDown={event => {
        if (event.target === event.currentTarget && ["Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", " "].includes(event.key)) {
          event.stopPropagation();
        }
      }}>
      {/* Keep one live text node for the number and its qualification. The comparison remains available for reading. */}
      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {found && report !== undefined ? `${narrowingMessages.recorded(found.index)} ${narrowingMessages.reported(report)}` : ""}
      </span>
      <div role="status" aria-live={report !== undefined ? "off" : undefined} aria-atomic="true">
        {found ? <>
          <p aria-hidden={report !== undefined}><b>{report === undefined ? t.found(found.index, timeOf(found.index)) : narrowingMessages.recorded(found.index)}</b></p>
          {report !== undefined && <p aria-hidden="true">{narrowingMessages.reported(report)}</p>}
          <p><b>{t.before}</b> {found.before || t.empty}</p>
          <p><b>{t.after}</b> {found.after || t.empty}</p>
        </> : <p>{question}</p>}
      </div>
      <div className={styles.actions}>
        {found ? <button type="button" ref={first} onClick={() => setMarks(empty)}>{t.again}</button> : <>
          <button type="button" ref={first} disabled={missing} onClick={() => mark(true)}>{t.still}</button>
          <button type="button" disabled={missing} onClick={() => mark(false)}>{t.other}</button>
        </>}
        <button type="button" ref={cancel} onClick={onClose}>{found ? t.close : t.cancel}</button>
      </div>
    </section>
  );
}
