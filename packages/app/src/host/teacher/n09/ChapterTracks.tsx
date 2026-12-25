"use client";

// "Poglavlja" beside "Sesije" under the paper (R-7, R-44, R-116): one row for each chapter, with the changes that touched it where
// they stand among all changes. The places are changes, never time, and the rows keep the order of the work: nothing is ranked.
import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import { chapterMessages as t } from "./chapter-tracks.messages.hr";
import type { ChapterRow, Stretch } from "./chapter-tracks";
import { kindFilter, LOOK_KINDS, type LookKind } from "./kinds";
import { sessionAt, sessionDay, type SessionSpan } from "./model";
import styles from "./ChapterTracks.module.css";

export type View = "sessions" | "chapters";
const VIEWS: readonly View[] = ["sessions", "chapters"];
const LABEL: Record<View, string> = { sessions: t.tabSessions, chapters: t.tabChapters };

/** The two views of how the work was made; the arrows move between them. */
export function ViewTabs({ view, onView }: { view: View; onView: (view: View) => void }) {
  const move = (e: KeyboardEvent<HTMLElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === "Home" ? "sessions" : e.key === "End" ? "chapters" : view === "sessions" ? "chapters" : "sessions";
    onView(next);
    // Each view draws the switch in its own heading, so the button to focus is there after the view is.
    requestAnimationFrame(() => document.getElementById(`rp-view-${next}`)?.focus());
  };
  return (
    <div className={styles.tabs} role="tablist" aria-label={t.tabsLabel} onKeyDown={move}>
      {VIEWS.map((id) => (
        <button key={id} type="button" role="tab" id={`rp-view-${id}`} aria-controls="rp-view" aria-selected={view === id} tabIndex={view === id ? 0 : -1}
          onClick={() => onView(id)}>{LABEL[id]}</button>
      ))}
    </div>
  );
}

/** Above this many stretches a row is one shape for each kind; an element for each would be thousands. */
const APART = 120;
/** The numbers of the sessions that stand closer than this share of the row are left out, so none lies over another. */
const NUMBER_ROOM = 0.06;

const percent = (part: number, of: number): string => `${(100 * part) / Math.max(1, of)}%`;

function Lane({ stretches, starts, total }: { stretches: readonly Stretch[]; starts: readonly number[]; total: number }) {
  const shapes = useMemo(() => {
    if (stretches.length <= APART) return null;
    const paths = new Map<LookKind, string>();
    for (const s of stretches) paths.set(s.kind, `${paths.get(s.kind) ?? ""}M${s.first - 1} 0h${s.last - s.first + 1}v1h-${s.last - s.first + 1}z`);
    return [...paths];
  }, [stretches]);
  return (
    <div className={styles.lane} aria-hidden="true">
      {starts.map((start) => <i key={start} style={{ left: percent(start - 1, total) }} />)}
      {shapes === null
        ? stretches.map((s) => <span key={s.first} data-tone={s.kind} style={{ left: percent(s.first - 1, total), width: percent(s.last - s.first + 1, total) }} />)
        : <svg viewBox={`0 0 ${total} 1`} preserveAspectRatio="none" focusable="false">{shapes.map(([kind, d]) => <path key={kind} d={d} data-tone={kind} />)}</svg>}
    </div>
  );
}

export type ChapterTracksProps = {
  tabs: ReactNode;
  rows: readonly ChapterRow[];
  spans: readonly SessionSpan[];
  total: number;
  /** Replays only the changes of the row. */
  onPlay: (from: HTMLElement, row: ChapterRow, label: string) => void;
  onOpen: (from: HTMLElement, change: number) => void;
  /** Shows the finished work at the heading. */
  onText: (from: HTMLElement, heading: string) => void;
};

export function ChapterTracks({ tabs, rows, spans, total, onPlay, onOpen, onText }: ChapterTracksProps) {
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const starts = spans.map((s) => s.first).filter((first) => first > 1);
  let lastShown = -Infinity;
  const numbers = spans.filter((s) => {
    const shown = (s.first - lastShown) / Math.max(1, total) >= NUMBER_ROOM;
    if (shown) lastShown = s.first;
    return shown;
  });
  const used = new Set(rows.flatMap((row) => row.stretches.map((s) => s.kind)));
  const dayOf = (step: number) => { const span = sessionAt(spans, step); return span === null ? null : sessionDay(span.startedAt); };
  return (
    <section className={styles.chapters} data-chapter-tracks="" aria-labelledby={`${id}t`}>
      <div className={styles.head}><h2 id={`${id}t`}>{t.title}</h2>{tabs}</div>
      <div className={styles.axis} aria-hidden="true">
        <span>{t.session}</span>
        <div>{numbers.map((s) => <span key={s.number} style={{ left: percent(s.first - 1, total) }}>{s.number}.</span>)}</div>
      </div>
      <ul>
        {rows.map((row, i) => {
          const label = row.label ?? (row.kind === "before" ? t.beforeFirst : t.gone);
          const shown = open === row.value;
          const kept = row.kept === null ? null : Math.round(row.kept * 100);
          const [first, last] = [row.steps[0], row.steps.at(-1)];
          return (
            <li key={row.value} data-open={shown ? "" : undefined}>
              <button type="button" className={styles.play} disabled={first === undefined} aria-label={t.play(label)} onClick={(e) => onPlay(e.currentTarget, row, label)}><i aria-hidden="true" /></button>
              <button type="button" className={styles.name} aria-expanded={shown} aria-controls={shown ? `${id}${i}` : undefined} onClick={() => setOpen(shown ? null : row.value)}>
                <b>{label}</b>
                <small>{first === undefined ? t.untouched : `${t.sessions(row.sessions.length)}, ${t.changes(row.steps.length)}`}</small>
              </button>
              <Lane stretches={row.stretches} starts={starts} total={total} />
              <div className={styles.kept}>{kept !== null && <><i aria-hidden="true" style={{ "--part": `${kept}%` } as CSSProperties} /><span>{t.kept(kept)}</span></>}</div>
              {shown && (
                <div id={`${id}${i}`} className={styles.more}>
                  <p>{[row.begunBefore === null ? "" : t.begunBefore(row.begunBefore), row.sessions.length === 0 ? "" : t.inSessions(row.sessions)].filter(Boolean).join(" ")}</p>
                  <div>
                    {first !== undefined && <button type="button" onClick={(e) => onOpen(e.currentTarget, first)}>{t.first(dayOf(first) ?? String(first))}</button>}
                    {last !== undefined && last !== first && <button type="button" onClick={(e) => onOpen(e.currentTarget, last)}>{t.last(dayOf(last) ?? String(last))}</button>}
                    {row.heading !== null && <button type="button" onClick={(e) => onText(e.currentTarget, row.heading!)}>{t.open}</button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className={styles.legend}>{LOOK_KINDS.filter((kind) => used.has(kind)).map((kind) => <span key={kind} data-tone={kind}>{kindFilter(kind)}</span>)}</div>
      <p className={styles.info}>{t.info}</p>
    </section>
  );
}
