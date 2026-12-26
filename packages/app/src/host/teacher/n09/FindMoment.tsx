"use client";

// "Pronađi trenutak promjene" (R-42) in the window of a paragraph: a few questions instead of a long list of changes.
import { useMemo, useRef, useState } from "react";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { displayMessages as d } from "./display.messages.hr";
import { LEAST_STATES, narrow, statesOf } from "./narrowing";
import { narrowingMessages as t } from "./narrowing.messages.hr";
import styles from "./SentenceTrail.module.css";

export function FindMoment({ history, at, onJump }: {
  history: readonly ParagraphHistoryEntry[]; at: number; onJump: (index: number) => void;
}) {
  const states = useMemo(() => statesOf(history, at), [history, at]);
  const [answers, setAnswers] = useState<readonly boolean[] | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  if (states.length < LEAST_STATES) return null;
  const now = answers && narrow(states.length, answers);
  const found = now?.done ? states[now.found]! : null;
  const asked = now && !now.done ? states[now.ask]! : null;
  // The first control stays in place through the whole search, so the focus is never lost when the answers give way to the result.
  const answer = (has: boolean) => { setAnswers([...(answers ?? []), has]); first.current?.focus(); };
  return (
    <div className={styles.trail} data-find-moment="">
      <button type="button" ref={first} aria-expanded={answers !== null} onClick={() => setAnswers(answers === null ? [] : null)}>{t.open}</button>
      {now && (
        <div role="status">
          {asked && (
            <>
              {answers?.length === 0 && <p>{t.intro}</p>}
              <p><b>{t.state(asked.index)}</b></p>
              <p data-state="">{asked.after === "" ? t.none : asked.after}</p>
            </>
          )}
          {found && (
            <>
              <p><b>{t.found(found.index)}</b></p>
              {found.before !== "" && <p><b>{d.sentenceBefore}</b> {found.before}</p>}
              <p><b>{d.sentenceAfter}</b> {found.after === "" ? t.none : found.after}</p>
              {found.gap && <p>{t.gap}</p>}
              <p>{t.more}</p>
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
