"use client";

// "Pronađi trenutak promjene" (R-42) in the window of a paragraph: a few questions instead of a long list of changes.
import { useMemo, useRef, useState } from "react";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { displayMessages as d } from "./display.messages.hr";
import { firstReport, LEAST_STATES, narrow, statesOf, type ReportedEvent } from "./narrowing";
import { narrowingMessages as t } from "./narrowing.messages.hr";
import { n09Messages } from "./messages.hr";
import styles from "./SentenceTrail.module.css";

export function FindMoment({ history, reports = [], at, onJump }: {
  reports?: readonly ReportedEvent[];
  history: readonly ParagraphHistoryEntry[]; at: number; onJump: (index: number) => void;
}) {
  const states = useMemo(() => statesOf(history, at), [history, at]);
  const [answers, setAnswers] = useState<readonly boolean[] | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  if (states.length < LEAST_STATES) return null;
  const now = answers && narrow(states.length, answers);
  const found = now?.done ? states[now.found]! : null;
  // A missing beginning precedes every visible state, not two states in the list.
  const gap = found && (found.gap || (found === states[0] && history.some(e => e.entry === "gap" && e.beforeIndex <= found.index)));
  const report = now?.done ? firstReport(reports, states[now.found - 1]?.index ?? 0, states[now.found]!.index) : undefined;
  const asked = now && !now.done ? states[now.ask]! : null;
  // The first control stays in place through the whole search, so the focus is never lost when the answers give way to the result.
  const answer = (has: boolean) => { setAnswers([...(answers ?? []), has]); first.current?.focus(); };
  return (
    <div className={styles.trail} data-find-moment="">
      <button type="button" ref={first} aria-expanded={answers !== null} onClick={() => setAnswers(answers === null ? [] : null)}>{t.open}</button>
      {/* Keep one live text node for the number and its qualification. The comparison remains available for reading. */}
      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {found && report !== undefined ? `${t.recorded(found.index)} ${t.reported(report)}${gap ? ` ${t.gap}` : ""}` : ""}
      </span>
      {now && (
        <div role="status" aria-live={report !== undefined ? "off" : undefined}>
          {asked && (
            <>
              {answers?.length === 0 && <p>{t.intro}</p>}
              <p><b>{t.state(asked.index)}</b></p>
              <p data-state="">{asked.after === "" ? t.none : asked.after}</p>
            </>
          )}
          {found && (
            <>
              <p aria-hidden={report !== undefined}><b>{report === undefined && !gap ? t.found(found.index) : t.recorded(found.index)}</b></p>
              {report !== undefined && <p aria-hidden="true">{t.reported(report)}</p>}
              {found.before !== "" && <p><b>{d.sentenceBefore}</b> {found.before}</p>}
              <p><b>{d.sentenceAfter}</b> {found.after === "" ? t.none : found.after}</p>
              {gap && <p aria-hidden={report !== undefined}>{t.gap}{report === undefined && ` ${n09Messages.gapCause}`}</p>}
              {report === undefined && !gap && <p>{t.more}</p>}
            </>
          )}
          {!now.done && <p>{t.left(now.left)}</p>}
        </div>
      )}
      {asked && (
        <>
          <button type="button" onClick={() => answer(true)}>{t.yes}</button>
          <button type="button" onClick={() => answer(false)}>{t.no}</button>
        </>
      )}
      {found && (
        <>
          <button type="button" onClick={() => onJump(found.index)}>{d.sentenceJump(found.index)}</button>
          <button type="button" onClick={() => { setAnswers([]); first.current?.focus(); }}>{t.again}</button>
        </>
      )}
    </div>
  );
}
