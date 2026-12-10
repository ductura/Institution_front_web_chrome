import { useId } from "react";

import styles from "./Charts.module.css";
import { areaPath, linePath, niceMax, summaryOf, type Reading } from "./scale";

export type StatTileProps = {
  title: string;
  /** The headline, already formatted ("3 d 4 h", "1,2"). */
  value: string;
  /** One muted line under it, which also says in words what the small line shows. */
  detail?: string;
  /** Values for the small line under the number, oldest first; left out, the tile is the number alone. */
  trend?: readonly Reading[];
  level?: 2 | 3;
};

const W = 200;
const H = 44;

/**
 * One headline number with an optional small trend line (DIZ-INFRA). The line is decoration: the number and
 * the detail line are the whole message, so a tile without a line says the same.
 */
export function StatTile({ title, value, detail, trend, level = 3 }: StatTileProps) {
  const id = useId();
  const Title = level === 2 ? "h2" : "h3";
  const summary = trend ? summaryOf(trend) : null;
  const top = niceMax(summary?.max ?? 0);
  const count = trend?.length ?? 0;
  const xs = (trend ?? []).map((_, index) => (count < 2 ? W / 2 : (W * index) / (count - 1)));
  const ys = (trend ?? []).map((reading) => (reading === null ? null : 2 + (H - 4) * (1 - Math.min(top, Math.max(0, reading)) / top)));
  return (
    <figure className={styles.figure}>
      <figcaption><Title id={id} className={styles.title}>{title}</Title></figcaption>
      <div className={styles.stat} role="group" aria-labelledby={id}>
        <p className={styles.statValue}>{value}</p>
        {detail ? <p className={styles.statDetail}>{detail}</p> : null}
        {summary ? (
          <svg className={`${styles.spark} ${styles.s0}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path className={styles.area} d={areaPath(xs, ys, H)} />
            <path className={styles.line} d={linePath(xs, ys)} vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
      </div>
    </figure>
  );
}
