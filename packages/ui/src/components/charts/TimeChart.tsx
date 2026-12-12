"use client";

import { useId, useState, type PointerEvent } from "react";

import styles from "./Charts.module.css";
import { areaPath, linePath, niceMax, summaryOf, ticksOf, type Reading, type Tone } from "./scale";

export type TimeSeries = { id: string; label: string; values: readonly Reading[] };

export type TimeChartLabels = {
  /** Column heads of the table under the chart: the series name, then the four numbers. */
  series: string; min: string; max: string; average: string; last: string;
  /** What a cell says when the series has no value in the range. */
  none: string;
  /** What the plot says when no series has any value. */
  empty: string;
};

export type TimeChartProps = {
  title: string;
  /** One instant per point, in milliseconds, oldest first; every series has the same length. */
  times: readonly number[];
  /** At most two series: the first takes the first chart colour, the second the second. */
  series: readonly TimeSeries[];
  format: (value: number) => string;
  formatTime: (time: number) => string;
  labels: TimeChartLabels;
  /** Fills the shape under each line. */
  area?: boolean;
  /** A fixed axis top (100 for a percentage); otherwise the top follows the data. */
  ceiling?: number;
  /** A dashed level across the plot with its own name, such as the number of cores under a load line. */
  reference?: { value: number; label: string };
  /** The state the first series is in now; it colours that line. For a chart of one series. */
  tone?: Tone;
  /** The state in words ("U redu"), shown under the title, so colour is never the only sign. */
  state?: string;
  level?: 2 | 3;
  /** The "last" cell is the final reading itself; a hidden (null) final reading stays hidden instead of showing an older value. */
  lastIsFinalReading?: boolean;
};

const W = 400;
const H = 190;
const LEFT = 46;
const RIGHT = 10;
const TOP = 10;
const BOTTOM = 24;
const SERIES = [styles.s0, styles.s1];

/**
 * A line or area chart over time (DIZ-INFRA). The drawing is decoration for a screen reader: the
 * table under it carries every series with its lowest, highest, average and last value, and it is
 * always on the page, so the chart never says something the text does not. One axis only.
 */
export function TimeChart({ title, times, series, format, formatTime, labels, area = false, ceiling, reference, tone, state, level = 3, lastIsFinalReading = false }: TimeChartProps) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const Title = level === 2 ? "h2" : "h3";
  const shown = series.slice(0, 2);
  const summaries = shown.map((one) => summaryOf(one.values));
  const highest = Math.max(0, reference?.value ?? 0, ...summaries.map((summary) => summary?.max ?? 0));
  const axisTop = ceiling ?? niceMax(highest);
  const count = times.length;
  const plotW = W - LEFT - RIGHT;
  const plotH = H - TOP - BOTTOM;
  const xs = times.map((_, index) => LEFT + (count < 2 ? plotW / 2 : (plotW * index) / (count - 1)));
  const yOf = (value: number) => TOP + plotH - (Math.min(axisTop, Math.max(0, value)) / axisTop) * plotH;
  const empty = summaries.every((summary) => summary === null);

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (count === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const index = Math.round(((x - LEFT) / plotW) * (count - 1));
    setAt(Math.min(count - 1, Math.max(0, index)));
  };

  const timeTicks = count < 2 ? [] : [0, Math.floor((count - 1) / 2), count - 1];
  const tipLeft = at !== null && xs[at]! > W / 2;

  return (
    <figure className={styles.figure} data-tone={tone}>
      <figcaption>
        <Title id={id} className={styles.title}>{title}</Title>
        {state ? <p className={`${styles.state} ${styles.stateStart}`}><span className={styles.stateMark} aria-hidden="true" />{state}</p> : null}
      </figcaption>
      <svg className={styles.plot} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false"
        onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {ticksOf(axisTop).map((tick) => (
          <g key={tick}>
            <line className={styles.grid} x1={LEFT} x2={W - RIGHT} y1={yOf(tick)} y2={yOf(tick)} />
            <text className={styles.tick} x={LEFT - 6} y={yOf(tick) + 4} textAnchor="end">{format(tick)}</text>
          </g>
        ))}
        {timeTicks.map((index, order) => (
          <text key={index} className={styles.tick} x={xs[index]} y={H - 6}
            textAnchor={order === 0 ? "start" : order === timeTicks.length - 1 ? "end" : "middle"}>{formatTime(times[index]!)}</text>
        ))}
        {reference ? (
          <g>
            <line className={styles.reference} x1={LEFT} x2={W - RIGHT} y1={yOf(reference.value)} y2={yOf(reference.value)} />
            <text className={styles.tick} x={W - RIGHT} y={yOf(reference.value) - 4} textAnchor="end">{reference.label}</text>
          </g>
        ) : null}
        {empty ? <text className={styles.emptyText} x={LEFT + plotW / 2} y={TOP + plotH / 2} textAnchor="middle">{labels.empty}</text> : null}
        {shown.map((one, order) => {
          const ys = one.values.map((value) => (value === null ? null : yOf(value)));
          return (
            <g key={one.id} className={SERIES[order]}>
              {area ? <path className={styles.area} d={areaPath(xs, ys, TOP + plotH)} /> : null}
              <path className={styles.line} d={linePath(xs, ys)} />
            </g>
          );
        })}
        {at !== null ? (
          <g>
            <line className={styles.cross} x1={xs[at]} x2={xs[at]} y1={TOP} y2={TOP + plotH} />
            {shown.map((one, order) => {
              const value = one.values[at];
              return value === null || value === undefined ? null
                : <circle key={one.id} className={`${styles.dot} ${SERIES[order]}`} cx={xs[at]} cy={yOf(value)} r={4} />;
            })}
            <g className={styles.tip}>
              <text x={tipLeft ? xs[at]! - 8 : xs[at]! + 8} y={TOP + 12} textAnchor={tipLeft ? "end" : "start"}>
                <tspan className={styles.tipTime}>{formatTime(times[at]!)}</tspan>
                {shown.map((one) => {
                  const value = one.values[at];
                  return (
                    <tspan key={one.id} x={tipLeft ? xs[at]! - 8 : xs[at]! + 8} dy={15}>
                      {shown.length > 1 ? `${one.label}: ` : ""}{value === null || value === undefined ? labels.none : format(value)}
                    </tspan>
                  );
                })}
              </text>
            </g>
          </g>
        ) : null}
      </svg>
      <table className={styles.legend} aria-labelledby={id}>
        <thead>
          <tr>
            <th scope="col">{labels.series}</th>
            <th scope="col">{labels.min}</th>
            <th scope="col">{labels.max}</th>
            <th scope="col">{labels.average}</th>
            <th scope="col">{labels.last}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((one, order) => {
            const summary = summaries[order];
            const cell = (value: number | undefined) => (value === undefined ? labels.none : format(value));
            return (
              <tr key={one.id}>
                <th scope="row"><span className={`${styles.swatch} ${SERIES[order]}`} aria-hidden="true" />{one.label}</th>
                <td>{cell(summary?.min)}</td>
                <td>{cell(summary?.max)}</td>
                <td>{cell(summary?.average)}</td>
                <td>{cell(lastIsFinalReading ? (one.values[one.values.length - 1] ?? undefined) : summary?.last)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}
