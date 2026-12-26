"use client";

import { useMemo, useState } from "react";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { annotationLabel } from "@/components/replay/replay-view";
import { shorten } from "./display";
import { displayMessages as d } from "./display.messages.hr";
import { sentenceRanges, sentenceTrail } from "./sentence-history";
import styles from "./SentenceTrail.module.css";

export function SentenceTrail({ text, history, at, levelOf, onJump }: {
  text: string; history: readonly ParagraphHistoryEntry[]; at: number; onJump: (index: number) => void;
  /** R-61: how the shown change is known; null where the record does not say. */
  levelOf?: (event: Extract<ParagraphHistoryEntry, { entry: "change" }>) => string | null;
}) {
  const ranges = useMemo(() => sentenceRanges(text), [text]);
  const [selected, setSelected] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const range = selected === null ? undefined : ranges[selected];
  const trail = useMemo(() => range && sentenceTrail(history, at, text, range), [history, at, text, range]);
  const position = cursor ?? (trail?.steps.length ?? 0) - 1;
  const step = trail?.steps[position];
  const level = step && levelOf?.(step.entry);
  if (!ranges.length) return null;
  return (
    <div className={styles.trail}>
      <button type="button" aria-expanded={selected !== null}
        onClick={() => { setSelected(selected === null ? 0 : null); setCursor(null); }}>{d.sentenceTitle}</button>
      {trail && (
        <>
          <select aria-label={d.sentenceChoose} value={selected ?? 0}
            onChange={(e) => { setSelected(Number(e.currentTarget.value)); setCursor(null); }}>
            {ranges.map((item, i) => <option key={i} value={i}>{i + 1}. {shorten(item.text, 72)}</option>)}
          </select>
          {trail.partial && <p role="note">{d.sentencePartial}</p>}
          {step ? (
            <>
              {trail.steps.length > 1 && <input type="range" min={0} max={trail.steps.length - 1}
                aria-label={d.sentenceSlider} aria-valuetext={d.paragraphChange(step.entry.index)} value={position}
                onChange={(e) => setCursor(Number(e.currentTarget.value))} />}
              <div aria-live="polite">
                {annotationLabel(step.entry) && <b>{annotationLabel(step.entry)}</b>}
                {step.before && <p><b>{d.sentenceBefore}</b> {step.before}</p>}
                <p><b>{d.sentenceAfter}</b> {step.after}</p>
                {level && <p>{level}</p>}
              </div>
              <button type="button" onClick={() => onJump(step.entry.index)}>{d.sentenceJump(step.entry.index)}</button>
            </>
          ) : <p>{d.sentenceEmpty}</p>}
        </>
      )}
    </div>
  );
}
