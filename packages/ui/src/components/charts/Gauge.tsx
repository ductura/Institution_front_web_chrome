import { useId } from "react";

import styles from "./Charts.module.css";
import { gaugeArc, type Tone } from "./scale";

export type GaugeProps = {
  title: string;
  /** The share shown, 0 to 100; null draws an empty gauge and says `none`. */
  percent: number | null;
  /** The number in the middle, already formatted ("42 %"). */
  display: string;
  /** One muted line under the number, such as "6,1 GB od 16 GB". */
  detail?: string;
  none: string;
  /** The state the value is in; it picks the colour. The word for it goes in `state`, so colour is never the only sign. */
  tone?: Tone;
  /** The state in words ("U redu"), shown under the number. */
  state?: string;
  level?: 2 | 3;
};

const W = 200;
const H = 118;
const R = 80;

/**
 * A half-circle gauge for one share (DIZ-INFRA). It is a meter to a screen reader, with the same
 * number that stands in the middle as its value text; the colour never carries the meaning alone.
 */
export function Gauge({ title, percent, display, detail, none, tone, state, level = 3 }: GaugeProps) {
  const id = useId();
  const Title = level === 2 ? "h2" : "h3";
  const known = percent !== null && Number.isFinite(percent);
  const value = known ? Math.min(100, Math.max(0, percent)) : 0;
  const text = known ? display : none;
  return (
    <figure className={styles.figure} data-tone={known ? tone : undefined}>
      <figcaption><Title id={id} className={styles.title}>{title}</Title></figcaption>
      <div className={styles.gauge} aria-labelledby={id} {...(known
        ? { role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(value), "aria-valuetext": [text, state, detail].filter(Boolean).join(", ") }
        : { role: "group" })}>
        {/* A meter must have a value; with none the gauge is a named group and the drawing says so in words. */}
        <svg viewBox={`0 0 ${W} ${H}`} focusable="false" {...(known ? { "aria-hidden": true } : { role: "img", "aria-label": text })}>
          <path className={styles.gaugeTrack} d={gaugeArc(1, W / 2, 100, R)} />
          {known && value > 0 ? <path className={styles.gaugeValue} d={gaugeArc(value / 100, W / 2, 100, R)} /> : null}
          <text className={styles.gaugeText} x={W / 2} y={96} textAnchor="middle">{text}</text>
        </svg>
        {state && known ? <p className={styles.state}><span className={styles.stateMark} aria-hidden="true" />{state}</p> : null}
        {detail ? <p className={styles.detail}>{detail}</p> : null}
      </div>
    </figure>
  );
}
