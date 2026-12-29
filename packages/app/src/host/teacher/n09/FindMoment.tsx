"use client";

// "Pronađi trenutak promjene" (R-42) in the window of a paragraph: a few questions instead of a long list of changes.
import { useMemo, useRef, useState } from "react";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { displayMessages as d } from "./display.messages.hr";
import { firstReport, LEAST_STATES, narrow, statesOf, type ParagraphState, type ReportedEvent } from "./narrowing";
import { narrowingMessages as t } from "./narrowing.messages.hr";
import { n09Messages } from "./messages.hr";
import styles from "./SentenceTrail.module.css";

type Selection = {
  states: readonly ParagraphState[]; from: number; to: number; answers: readonly boolean[] | null;
};

export function FindMoment({ history, reports = [], at, onJump }: {
  reports?: readonly ReportedEvent[];
  history: readonly ParagraphHistoryEntry[]; at: number; onJump: (index: number) => void;
}) {
  const states = useMemo(() => statesOf(history, at), [history, at]);
  const [search, setSearch] = useState<Selection | null>(null);
  if (search && search.states !== states) setSearch(null);
  const first = useRef<HTMLButtonElement>(null);
  if (states.length < LEAST_STATES) return null;
  const choice = search?.states === states ? search : null;
  const reset = () => {
    setSearch({ states, from: 0, to: states.length, answers: null });
    first.current?.focus();
  };
  const now = choice?.answers && narrow(choice.from - 1, choice.to - 1, choice.answers);
  const found = now?.done ? states[now.found]! : null;
  // A missing beginning precedes every visible state, not two states in the list.
  const gap = found && (found.gap || (found === states[0] && history.some(e => e.entry === "gap" && e.beforeIndex <= found.index)));
  const previous = now?.done ? states[now.found - 1] : undefined;
  const limit = gap ? t.gap : previous && found && previous.after !== found.before ? t.mismatch : null;
  const report = now?.done ? firstReport(reports, states[now.found - 1]?.index ?? 0, states[now.found]!.index) : undefined;
  const asked = now && !now.done ? states[now.ask]! : null;
  // The first control stays in place through the whole search, so the focus is never lost when the answers give way to the result.
  const answer = (has?: boolean) => {
    if (!choice || choice.from >= choice.to) return;
    setSearch({ ...choice, answers: has === undefined ? [] : [...(choice.answers ?? []), has] });
    first.current?.focus();
  };
  return (
    <div className={styles.trail} data-find-moment="">
      <button type="button" ref={first} aria-expanded={!!choice} onClick={() => choice ? setSearch(null) : reset()}>{t.open}</button>
      {choice && !choice.answers && (
        <>
          <p>{t.intro}</p>
          {(["from", "to"] as const).map(side => {
            const position = choice[side];
            const text = position === 0 ? states[0]!.before : states[position - 1]!.after;
            return (
              <div key={side}>
                <label>{side === "from" ? t.without : t.having}
                  <select value={position} onChange={event => setSearch({ ...choice, [side]: Number(event.target.value) })}>
                    {side === "from" && <option value={0}>{t.before(states[0]!.index)}</option>}
                    {states.map(({ index }, i) => <option key={index} value={i + 1}>{t.after(index)}</option>)}
                  </select>
                </label>
                <p aria-live="polite">{text || t.none}</p>
              </div>
            );
          })}
          {choice.from >= choice.to && <p role="status">{t.order}</p>}
          <button type="button" disabled={choice.from >= choice.to} onClick={() => answer()}>{t.start}</button>
        </>
      )}
      {/* Keep one live text node for the number and its qualification. The comparison remains available for reading. */}
      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {found && report !== undefined ? `${t.recorded(found.index)} ${t.reported(report)}${limit ? ` ${limit}` : ""}` : ""}
      </span>
      {now && (
        <div role="status" aria-live={report !== undefined ? "off" : undefined}>
          {asked && (
            <>
              <p><b>{t.state(asked.index)}</b></p>
              <p data-state="">{asked.after === "" ? t.none : asked.after}</p>
            </>
          )}
          {found && (
            <>
              <p aria-hidden={report !== undefined}><b>{report === undefined && !limit ? t.found(found.index) : t.recorded(found.index)}</b></p>
              {report !== undefined && <p aria-hidden="true">{t.reported(report)}</p>}
              {found.before !== "" && <p><b>{d.sentenceBefore}</b> {found.before}</p>}
              <p><b>{d.sentenceAfter}</b> {found.after === "" ? t.none : found.after}</p>
              {limit && <p aria-hidden={report !== undefined}>{limit}{gap && report === undefined && ` ${n09Messages.gapCause}`}</p>}
              {report === undefined && !limit && <p>{t.more}</p>}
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
          <button type="button" onClick={reset}>{t.again}</button>
        </>
      )}
    </div>
  );
}
