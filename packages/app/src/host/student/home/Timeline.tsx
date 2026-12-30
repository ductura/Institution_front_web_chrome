"use client";

import { useEffect, useMemo, useRef } from "react";

import { courseSlots } from "./desk";
import { useGoals } from "./details";
import { shortDate, wholeNumber } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import { semesterAxis, type Busy } from "./semester-axis";
import look from "../look/look.module.css";
import styles from "./Timeline.module.css";

const LINES = [21, 23, 19, 22, 23, 15];
/** About this many words fill one drawn line of the small sheet. */
const WORDS_PER_LINE = 300;

const FULL = LINES.reduce((sum, w) => sum + w, 0);
/** The drawn lines of a sheet filled to a share of its goal; the last one may be written in part. */
export function writtenLines(share: number): number[] {
  let left = FULL * Math.min(1, Math.max(0, share));
  return LINES.map((w) => { const part = Math.min(w, left); left -= part; return Math.round(part * 10) / 10; }).filter((w) => w > 0);
}

/**
 * The small sheet shows what the big one does: a cover, a notice, the written lines, marked lines or a submitted text.
 * With a word goal the whole sheet is the goal: the written part in ink, the rest as faint lines.
 */
function Mini({ row, goal }: { row: TaskRow; goal: number | undefined }) {
  const line = (y: number, w: number, x = 4) => <path key={y} className={styles.ln} d={`M${x} ${y}h${w}`} />;
  const writing = row.kind === "rad" && !row.revision;
  const n = row.kind === "obavijest" ? 3 : !writing ? LINES.length
    : row.words === undefined ? 3 : Math.min(LINES.length, Math.max(1, Math.round(row.words / WORDS_PER_LINE)));
  const share = writing && goal !== undefined && row.words !== undefined ? row.words / goal : null;
  return (
    <svg viewBox="0 0 30 42" aria-hidden="true">
      <path className={styles.sh} d="M.6 0H24.500L30 5.500V41.400a.6.6 0 0 1-.6.6H.6A.6.6 0 0 1 0 41.400V.6A.6.6 0 0 1 .6 0Z" />
      <path className={styles.rb} d="M4-1.500h4.400v10L6.200 6.700 4 8.500Z" />
      {row.kind === "zadatak" ? <><path className={styles.hd} d="M8 19.5h14M10.5 23.5h9" />{line(35, 8, 11)}</> : (
        <>
          {row.revision ? <path className={styles.hl} d="M3.5 21.6h23M3.5 25.2h17" /> : null}
          <path className={styles.hd} d={`M4 13.5h${row.kind === "obavijest" ? 17 : 12}`} />
          {share === null ? LINES.slice(0, n).map((w, i) => line(18 + i * 3.6, writing && i === n - 1 ? w * 0.6 : w)) : (
            <>
              <path className={styles.rest} d={LINES.map((w, i) => `M4 ${18 + i * 3.6}h${w}`).join("")} />
              <path className={styles.ink} d={writtenLines(share).map((w, i) => `M4 ${18 + i * 3.6}h${w}`).join("")} />
            </>
          )}
          {row.kind === "predano" ? <><circle className={styles.ok} cx="22.5" cy="33.5" r="5" /><path className={styles.okt} d="m20.2 33.6 1.6 1.6 3-3.2" /></> : null}
        </>
      )}
      <path className={styles.fd} d="M24.500 0c.5 2 .4 3.700 0 5.500 1.800-.4 3.500-.5 5.500 0Z" />
    </svg>
  );
}

function BusyWords({ busy: { at, clash, fits } }: { busy: Busy }) {
  const n = clash.kind === "week" ? clash.rows.length : 2;
  const count = t.mz.counted[n] ?? String(n);
  return (
    <span className={fits ? styles.busyt : styles.sr} style={fits ? { left: `${at}%` } : undefined}>
      {count} {n < 5 ? t.desk.deadlineForms[1] : t.desk.deadlineForms[2]}<br />{clash.kind === "week" ? t.mz.sameWeek : t.mz.twoDays}
    </span>
  );
}

/** The semester: a small sheet stands on every deadline; choosing one opens its task below. */
export function Timeline({ rows, now, picked, centerOn, onPick }: { rows: readonly TaskRow[]; now: number; picked: string | null; centerOn?: string; onPick: (row: TaskRow) => void }) {
  const axis = useMemo(() => semesterAxis(rows, now), [rows, now]);
  const slots = useMemo(() => courseSlots(rows.map((row) => row.course)), [rows]);
  const goals = useGoals(rows);
  const track = useRef<HTMLDivElement>(null);
  const position = axis?.marks.find(mark => mark.row.id === (picked ?? centerOn))?.at ?? axis?.now;
  useEffect(() => {
    const node = track.current;
    if (!node || position === undefined) return;
    const reveal = () => {
      const strip = node.firstElementChild;
      if (!strip || node.scrollWidth <= node.clientWidth) return;
      node.scrollLeft = Math.max(0, strip.clientWidth * position / 100 - node.clientWidth / 2);
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(node);
    return () => observer.disconnect();
  }, [position]);
  if (axis === null) return null;
  /** The task in words: its deadline and, once known, how much of it is written. */
  const written = (row: TaskRow) => {
    const goal = goals.get(row.id);
    return goal === undefined || row.words === undefined ? "" : `, ${t.mz.markWords.replace("{n}", wholeNumber(row.words)).replace("{goal}", wholeNumber(goal))}`;
  };
  const left = (at: number) => ({ left: `${at}%` });
  return (
    <section className={styles.sem} aria-label={t.mz.semester}>
      <div ref={track} className={styles.run}>
        <div className={styles.axis}>
          {axis.months.map(({ month, at }) => <span key={month} className={styles.month} style={left(at)}>{t.mz.months[month - 1]}</span>)}
          {axis.far === null ? null : (
            <>
              <span className={styles.month} style={left(axis.far.at)}>{axis.far.month === null ? t.mz.later : t.mz.months[axis.far.month - 1]}</span>
              <span className={styles.gap} style={left(axis.end)} />
            </>
          )}
          <span className={styles.ground} style={{ width: `${axis.end}%` }} />
          {axis.busy.map((busy) => <BusyWords key={busy.at} busy={busy} />)}
          <span className={styles.past} style={{ width: `${axis.now}%` }} />
          {axis.marks.map(({ row, day, at }) => (
            <button key={row.id} type="button" className={styles.due} data-slot={slots.get(row.course)} style={left(at)} aria-pressed={row.id === picked} title={`${row.title}${written(row)}`}
              aria-label={(row.kind === "predano" ? t.mz.markSent : t.mz.markDue).replace("{title}", row.title).replace("{date}", `${shortDate(row.dueAt)} ${day.slice(0, 4)}.`) + written(row)}
              onClick={() => onPick(row)}>
              <b>{Number(day.slice(8))}.</b><Mini row={row} goal={goals.get(row.id)} />
            </button>
          ))}
          <span className={styles.now} style={left(axis.now)} /><span className={styles.nowt} style={left(axis.now)}>{t.mz.today}</span>
        </div>
      </div>
    </section>
  );
}
