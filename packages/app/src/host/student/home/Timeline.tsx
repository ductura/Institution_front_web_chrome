"use client";

import { useMemo } from "react";

import { courseSlots } from "./desk";
import { shortDate } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import { semesterAxis, type Busy } from "./semester-axis";
import look from "../look/look.module.css";
import styles from "./Timeline.module.css";

const LINES = [21, 23, 19, 22, 23, 15];
/** About this many words fill one drawn line of the small sheet. */
const WORDS_PER_LINE = 300;

/** The small sheet shows what the big one does: a cover, a notice, the written lines, marked lines or a submitted text. */
function Mini({ row }: { row: TaskRow }) {
  const line = (y: number, w: number, x = 4) => <path key={y} className={styles.ln} d={`M${x} ${y}h${w}`} />;
  const writing = row.kind === "rad" && !row.revision;
  const n = row.kind === "obavijest" ? 3 : !writing ? LINES.length
    : row.words === undefined ? 3 : Math.min(LINES.length, Math.max(1, Math.round(row.words / WORDS_PER_LINE)));
  return (
    <svg viewBox="0 0 30 42" aria-hidden="true">
      <path className={styles.sh} d="M.6 0H24.500L30 5.500V41.400a.6.6 0 0 1-.6.6H.6A.6.6 0 0 1 0 41.400V.6A.6.6 0 0 1 .6 0Z" />
      <path className={styles.rb} d="M4-1.500h4.400v10L6.200 6.700 4 8.500Z" />
      {row.kind === "zadatak" ? <><path className={styles.hd} d="M8 19.5h14M10.5 23.5h9" />{line(35, 8, 11)}</> : (
        <>
          {row.revision ? <path className={styles.hl} d="M3.5 21.6h23M3.5 25.2h17" /> : null}
          <path className={styles.hd} d={`M4 13.5h${row.kind === "obavijest" ? 17 : 12}`} />
          {LINES.slice(0, n).map((w, i) => line(18 + i * 3.6, writing && i === n - 1 ? w * 0.6 : w))}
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
export function Timeline({ rows, now, picked, onPick }: { rows: readonly TaskRow[]; now: number; picked: string | null; onPick: (row: TaskRow) => void }) {
  const axis = useMemo(() => semesterAxis(rows, now), [rows, now]);
  const slots = useMemo(() => courseSlots(rows.map((row) => row.course)), [rows]);
  if (axis === null) return null;
  const left = (at: number) => ({ left: `${at}%` });
  return (
    <section className={styles.sem} aria-label={t.mz.semester}>
      <div className={styles.run}>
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
            <button key={row.id} type="button" className={styles.due} data-slot={slots.get(row.course)} style={left(at)} aria-pressed={row.id === picked} title={row.title}
              aria-label={(row.kind === "predano" ? t.mz.markSent : t.mz.markDue).replace("{title}", row.title).replace("{date}", `${shortDate(row.dueAt)} ${day.slice(0, 4)}.`)}
              onClick={() => onPick(row)}>
              <b>{Number(day.slice(8))}.</b><Mini row={row} />
            </button>
          ))}
          <span className={styles.now} style={left(axis.now)} /><span className={styles.nowt} style={left(axis.now)}>{t.mz.today}</span>
        </div>
      </div>
    </section>
  );
}
