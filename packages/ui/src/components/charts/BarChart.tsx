"use client";

import { useId, useState } from "react";

import styles from "./Charts.module.css";
import { niceMax, ticksOf, type Reading, type Tone } from "./scale";

/** A bar may carry the state its value is in, which picks its colour; the table and the page say it in words. */
export type Bar = { id: string; label: string; value: Reading; tone?: Tone; state?: string };

export type BarChartProps = {
  title: string;
  bars: readonly Bar[];
  format: (value: number) => string;
  /** Column heads of the table that says the same as the bars, and the text for a missing value. */
  labels: { item: string; value: string; none: string; empty: string; show: string; state?: string };
  /** A fixed axis top (100 for a percentage); otherwise the top follows the data. */
  ceiling?: number;
  /** Writes each bar's number above it; for a few wide bars. A long row shows the number on hover and in the table. */
  values?: boolean;
  /** Names under the bars: every one, or only the first, middle and last of a long row. */
  names?: "all" | "ends";
  /** A wide chart spans the whole card row. */
  wide?: boolean;
  /** On a page of flat rows the chart has no panel: only the drawing and its title. */
  flat?: boolean;
  level?: 2 | 3;
};

const H = 190;
const LEFT = 46;
const RIGHT = 10;
const TOP = 22;
const BOTTOM = 24;
const GAP = 2;

/**
 * Upright bars from a common baseline (DIZ-INFRA): rounded tops, a 2 px gap, one colour, because the
 * bars are one measure. The drawing is decoration for a screen reader; the same numbers stand in the
 * table under it, which a sighted reader opens with "Prikaži podatke" when the bars carry no numbers.
 */
export function BarChart({ title, bars, format, labels, ceiling, values = false, names = "all", wide = false, flat = false, level = 3 }: BarChartProps) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const Title = level === 2 ? "h2" : "h3";
  const W = wide ? 820 : 400;
  const plotW = W - LEFT - RIGHT;
  const plotH = H - TOP - BOTTOM;
  const known = bars.map((bar) => bar.value).filter((value): value is number => value !== null);
  const axisTop = ceiling ?? niceMax(Math.max(0, ...known));
  const slot = bars.length === 0 ? plotW : plotW / bars.length;
  const width = Math.max(1, Math.min(72, slot - GAP));
  const xOf = (index: number) => LEFT + slot * index + (slot - width) / 2;
  const hOf = (value: number) => (Math.min(axisTop, Math.max(0, value)) / axisTop) * plotH;
  const named = (index: number) => names === "all" || index === 0 || index === bars.length - 1 || index === Math.floor((bars.length - 1) / 2);
  const display = (value: Reading) => (value === null ? labels.none : format(value));

  return (
    <figure className={styles.figure} data-wide={wide || undefined} data-flat={flat || undefined}>
      <figcaption><Title id={id} className={styles.title}>{title}</Title></figcaption>
      <svg className={styles.plot} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" onPointerLeave={() => setAt(null)}>
        {ticksOf(axisTop).map((tick) => {
          const y = TOP + plotH - hOf(tick);
          return (
            <g key={tick}>
              <line className={styles.grid} x1={LEFT} x2={W - RIGHT} y1={y} y2={y} />
              <text className={styles.tick} x={LEFT - 6} y={y + 4} textAnchor="end">{format(tick)}</text>
            </g>
          );
        })}
        {known.length === 0 ? <text className={styles.emptyText} x={LEFT + plotW / 2} y={TOP + plotH / 2} textAnchor="middle">{labels.empty}</text> : null}
        {bars.map((bar, index) => {
          const height = bar.value === null ? 0 : Math.max(bar.value > 0 ? 2 : 0, hOf(bar.value));
          const x = xOf(index);
          const y = TOP + plotH - height;
          const radius = Math.min(4, width / 2, height);
          return (
            <g key={bar.id} onPointerEnter={() => setAt(index)}>
              <rect className={styles.hit} x={LEFT + slot * index} y={TOP} width={slot} height={plotH} />
              {height > 0 ? (
                <path className={styles.bar} data-tone={bar.tone} data-on={at === index || undefined}
                  d={`M${x} ${y + height}V${y + radius}Q${x} ${y} ${x + radius} ${y}H${x + width - radius}Q${x + width} ${y} ${x + width} ${y + radius}V${y + height}Z`} />
              ) : null}
              {values || at === index ? (
                <text className={styles.barValue} x={Math.min(W - RIGHT - 2, Math.max(LEFT + 2, x + width / 2))} y={Math.max(12, y - 6)}
                  textAnchor={!values && x + width / 2 > W - 60 ? "end" : !values && x + width / 2 < LEFT + 50 ? "start" : "middle"}>
                  {values ? display(bar.value) : `${bar.label}: ${display(bar.value)}${bar.state ? `, ${bar.state}` : ""}`}
                </text>
              ) : null}
              {named(index) ? (
                <text className={styles.tick} x={x + width / 2} y={H - 6}
                  textAnchor={names === "all" ? "middle" : index === 0 ? "start" : index === bars.length - 1 ? "end" : "middle"}>{bar.label}</text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <details className={styles.data}>
        <summary>{labels.show}</summary>
        <table className={styles.legend} aria-labelledby={id}>
          <thead><tr><th scope="col">{labels.item}</th><th scope="col">{labels.value}</th>{labels.state ? <th scope="col">{labels.state}</th> : null}</tr></thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.id}><th scope="row">{bar.label}</th><td>{display(bar.value)}</td>{labels.state ? <td>{bar.state ?? labels.none}</td> : null}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
