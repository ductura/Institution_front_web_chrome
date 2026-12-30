"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { chapterMessages as t } from "../chapter-tracks.messages.hr";
import { kindTitle } from "../kinds";
import { chapterPhases, type PhaseSource } from "./chapter-phases";
import type { ChapterActions } from "./ChapterGrid";
import type { GridRow } from "./grid";
import { madeMessages as m } from "./messages.hr";
import styles from "./ChapterPhases.module.css";

const PAGE = 8;

export function ChapterPhases({ rows, row, spans, kinds, onOpen }: PhaseSource & Pick<ChapterActions, "onOpen"> & {
  rows: readonly GridRow[]; row: GridRow;
}) {
  const phases = useMemo(() => chapterPhases(row, rows, { spans, kinds }), [row, rows, spans, kinds]);
  const [picked, setPicked] = useState<{ row: GridRow; first: number } | null>(null);
  const phase = (picked?.row === row && phases.find(p => p.first === picked.first)) || phases[0];
  const focusFirst = useRef(false);
  const marker = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (focusFirst.current) marker.current?.focus();
    focusFirst.current = false;
  }, [phase]);
  if (!phase) return null;
  const start = Math.floor(phases.indexOf(phase) / PAGE) * PAGE;
  const page = phases.slice(start, start + PAGE);
  const turn = (index: number) => {
    const next = phases[index];
    if (!next) return;
    focusFirst.current = true;
    setPicked({ row, first: next.first });
  };
  return <div role="group" aria-label={t.phases}>
    <p>{t.grouping}</p>
    <div>
      <select aria-label={t.phases} value={phase.first}
        onChange={event => setPicked({ row, first: Number(event.currentTarget.value) })}>
        {phases.map((p, index) => <option key={p.first} value={p.first}>{t.phase(index + 1, p.first)}</option>)}
      </select>
      <button className="btn secondary" type="button" onClick={event => onOpen(event.currentTarget, phase.first)}>
        {t.openPhase}
      </button>
    </div>
    <p role="status">{m.session(phase.session)}. {kindTitle(phase.kind)}. {t.changes(phase.last - phase.first + 1)}.</p>
    <section className={styles.markers} aria-label={t.milestones}>
      <p>{t.meaning}</p>
      <ol start={start + 1}>
        {page.map((p, index) => (
          <li key={p.first}>
            <button type="button" ref={index === 0 ? marker : undefined} aria-current={p === phase ? "true" : undefined}
              aria-label={`${t.phase(start + index + 1, p.first)}. ${m.session(p.session)}. ${kindTitle(p.kind)}. ${t.openPhase}`}
              onClick={event => {
                setPicked({ row, first: p.first });
                onOpen(event.currentTarget, p.first);
              }}>
              <span aria-hidden="true">{p === phase ? "◆" : "◇"}</span>{start + index + 1}
            </button>
          </li>
        ))}
      </ol>
      {phases.length > PAGE && <div>
        <button type="button" className="btn secondary" disabled={!start} onClick={() => turn(start - PAGE)}>{t.previousPhases}</button>
        <button type="button" className="btn secondary" disabled={start + PAGE >= phases.length} onClick={() => turn(start + PAGE)}>{t.nextPhases}</button>
      </div>}
    </section>
  </div>;
}
