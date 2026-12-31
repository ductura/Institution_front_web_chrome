"use client";

// The chapters under the columns of the sessions (R-7, R-44, R-116): a cell is what one session did in one chapter. A cell opens
// the replay of that chapter there; the name of a chapter opens what is known about it. The rows keep the order of the work: nothing is ranked.
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import type { Column } from "../../work-overview/columns";
import { overviewMessages as o } from "../../work-overview/messages.hr";
import type { ChapterRow } from "../chapter-tracks";
import { chapterMessages as t } from "../chapter-tracks.messages.hr";
import { KindIcon } from "../KindIcon";
import { ChapterPhases } from "./ChapterPhases";
import type { PhaseSource } from "./chapter-phases";
import type { Cell, GridRow } from "./grid";
import { madeMessages as m } from "./messages.hr";
import styles from "./Made.module.css";

export const chapterLabel = (row: ChapterRow): string => row.label ?? (row.kind === "before" ? t.beforeFirst : t.gone);

const MOVES: Partial<Record<string, readonly [row: number, column: number]>> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

export type ChapterActions = {
  /** Replays only the changes of the chapter. */
  onPlay: (from: HTMLElement, row: ChapterRow, label: string) => void;
  /** Opens the replay at a change; with a chapter, only its changes are replayed. */
  onOpen: (from: HTMLElement, change: number, chapter?: ChapterRow) => void;
  /** Shows the finished work at the heading. */
  onText: (from: HTMLElement, heading: string) => void;
};

export function ChapterGrid({ phaseSource, rows, columns, session, chosen, open, onToggle, kept, onPlay, onOpen, onText }: ChapterActions & {
  phaseSource?: PhaseSource | null;
  rows: readonly GridRow[]; columns: readonly Column[];
  /** The columns are sessions, not periods. */
  session: boolean; chosen: number | null;
  /** The chapter whose facts are shown, and how much of its text stands (0 to 1), once it is counted. */
  open: string | null; onToggle: (chapter: string) => void; kept: number | null;
}) {
  const id = useId();
  const grid = useRef<HTMLDivElement>(null);
  // One stop for Tab; the arrows walk from a cell to the next one that holds something.
  const first = rows.findIndex((row) => row.cells.some((cell) => cell !== null));
  const [at, setAt] = useState<readonly [number, number] | null>(null);
  const stop = at !== null && rows[at[0]]?.cells[at[1]] ? at : first < 0 ? null : [first, rows[first]!.cells.findIndex((cell) => cell !== null)] as const;
  const before = rows[0]?.chapter.kind === "before" ? 1 : 0;
  const move = (event: KeyboardEvent, row: number, column: number) => {
    const by = MOVES[event.key];
    if (by === undefined) return;
    event.preventDefault();
    let [r, c] = [row + by[0], column + by[1]];
    while (rows[r] !== undefined && c >= 0 && c < columns.length && !rows[r]!.cells[c]) { r += by[0]; c += by[1]; }
    if (!rows[r]?.cells[c]) return;
    setAt([r, c]);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus();
  };
  const what = (cell: Cell) => [m.changes(cell.changes), ...cell.parts.map((p) => `${o.kind[p.kind]} ${p.words}`), ...(cell.removed > 0 ? [`${o.removed} ${cell.removed}`] : [])].join(", ");
  return (
    <div ref={grid} className={styles.grid} role="grid" aria-label={m.chapters} data-one={open !== null || undefined} style={{ "--n": columns.length } as CSSProperties}>
      {rows.map(({ chapter, cells }, r) => {
        const label = chapterLabel(chapter), shown = open === chapter.value;
        const [from, to] = [chapter.steps[0], chapter.steps.at(-1)];
        return (
          <div key={chapter.value} className={styles.row} role="row" data-open={shown || undefined}>
            <div role="rowheader" className={styles.head}>
              <button type="button" aria-label={label}
                data-chapter-number={chapter.kind === "chapter" && !/^\d+[.)]\s/.test(label) ? r + 1 - before : undefined}
                aria-expanded={shown} aria-controls={shown ? `${id}${r}` : undefined} title={label} onClick={() => onToggle(chapter.value)}>{label}</button>
            </div>
            {cells.map((cell, c) => (
              <div key={c} role="gridcell" className={styles.cell} data-chosen={columns[c]!.index === chosen || undefined}>
                {cell !== null && (
                  <button type="button" data-cell={`${r}-${c}`} tabIndex={stop?.[0] === r && stop[1] === c ? 0 : -1}
                    aria-label={m.cell(label, session ? m.session(columns[c]!.number) : columns[c]!.label, what(cell))}
                    onFocus={() => setAt([r, c])} onKeyDown={(event) => move(event, r, c)} onClick={(event) => onOpen(event.currentTarget, cell.first, chapter)}>
                    <span data-none={cell.width === 0 || undefined} style={{ "--w": `${cell.width}%` } as CSSProperties}>
                      {cell.width === 0 ? <i data-kind="other" /> : cell.parts.map((p) => <i key={p.kind} data-kind={p.kind} style={{ flexGrow: p.words }} />)}
                      {cell.removed > 0 && <i data-kind="removed" style={{ flexGrow: cell.removed }} />}
                    </span>
                  </button>
                )}
              </div>
            ))}
            {shown && (
              <div id={`${id}${r}`} role="gridcell" className={styles.facts}>
                <p>{[from === undefined ? t.untouched : `${t.sessions(chapter.sessions.length)}, ${t.changes(chapter.steps.length)}${kept === null ? "" : `, ${t.kept(Math.round(kept * 100))}`}.`,
                  chapter.begunBefore === null ? "" : t.begunBefore(chapter.begunBefore), chapter.sessions.length === 0 ? "" : t.inSessions(chapter.sessions)].filter(Boolean).join(" ")}</p>
                <div>
                  {from !== undefined && <button type="button" className="btn secondary" onClick={(e) => onPlay(e.currentTarget, chapter, label)}><KindIcon name="play" size={14} />{m.playChapter}</button>}
                  {to !== undefined && to !== from && <button type="button" className="btn secondary" onClick={(e) => onOpen(e.currentTarget, to)}>{t.last}</button>}
                  {chapter.heading !== null && <button type="button" className="btn secondary" onClick={(e) => onText(e.currentTarget, chapter.heading!)}>{t.open}</button>}
                </div>
                {phaseSource && <ChapterPhases row={rows[r]!} rows={rows} spans={phaseSource.spans} kinds={phaseSource.kinds} onOpen={onOpen} />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
