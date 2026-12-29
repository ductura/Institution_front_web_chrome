"use client";

import { useMemo, useState } from "react";
import { chapterMessages as t } from "../chapter-tracks.messages.hr";
import { kindTitle } from "../kinds";
import { chapterPhases, type PhaseSource } from "./chapter-phases";
import type { ChapterActions } from "./ChapterGrid";
import type { GridRow } from "./grid";
import { madeMessages as m } from "./messages.hr";

export function ChapterPhases({ rows, row, spans, kinds, onOpen }: PhaseSource & Pick<ChapterActions, "onOpen"> & {
  rows: readonly GridRow[]; row: GridRow;
}) {
  const phases = useMemo(() => chapterPhases(row, rows, { spans, kinds }), [row, rows, spans, kinds]);
  const [picked, setPicked] = useState<{ row: GridRow; first: number } | null>(null);
  const phase = (picked?.row === row && phases.find(p => p.first === picked.first)) || phases[0];
  if (!phase) return null;
  return <div role="group" aria-label={t.phases}>
    <p>{t.grouping}</p>
    <div>
      <select aria-label={t.phases} value={phase.first}
        onChange={event => setPicked({ row, first: Number(event.currentTarget.value) })}>
        {phases.map((p, index) => <option key={p.first} value={p.first}>{t.phase(index + 1, p.first)}</option>)}
      </select>
      <button className="btn secondary" type="button" onClick={event => onOpen(event.currentTarget, phase.first)}>
        <span aria-hidden="true">◇</span>{t.openPhase}
      </button>
    </div>
    <p role="status">{m.session(phase.session)}. {kindTitle(phase.kind)}. {t.changes(phase.last - phase.first + 1)}.</p>
  </div>;
}
