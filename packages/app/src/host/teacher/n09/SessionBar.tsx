"use client";

// The track of the replay (REPRODUKCIJA-IZGLED-2): the sessions as segments of one bar in change order, the kinds of the
// changes under them, and one slider over it all. It shows the whole record or, on request, the session the replay is in.
// Positions are changes, never time: the record has no time of a single change.
import { useMemo, type CSSProperties } from "react";

import { kindTitle, LOOK_KINDS, type KindRun, type LookKind } from "./kinds";
import { sessionDate, type SessionSpan } from "./model";
import { kindMessages as km, trackMessages as tm } from "./messages.hr";
import css from "./SessionBar.module.css";

export type Loop = { from: number; to: number };

export type SessionBarProps = {
  spans: readonly SessionSpan[]; runs: readonly KindRun[];
  n: number; total: number; held: boolean;
  /** The session the replay is in, and whether the track shows only that one. */
  session: SessionSpan | null; alone: boolean;
  kind: LookKind | null; filter: LookKind | null;
  bookmarks: readonly number[]; submitted: number | null; loop: Loop | null;
  onSeek: (change: number) => void;
};

const share = (part: number, of: number): string => `${(100 * part) / Math.max(1, of)}%`;

/** One path for each kind over the changes `first` to `last`; a run is a filled box as wide as its changes. */
function strips(runs: readonly KindRun[], first: number, last: number) {
  const paths = new Map<LookKind, string>();
  for (const run of runs) {
    const from = Math.max(first, run.first);
    const to = Math.min(last, run.last);
    if (from <= to) paths.set(run.kind, `${paths.get(run.kind) ?? ""}M${from - first} 0h${to - from + 1}v1h-${to - from + 1}z`);
  }
  // Typing is drawn first, so a single paste among thousands of keys is never covered.
  return LOOK_KINDS.flatMap((kind) => (paths.has(kind) ? [{ kind, d: paths.get(kind)! }] : []));
}

export function SessionBar({ spans, runs, n, total, held, session, alone, kind, filter, bookmarks, submitted, loop, onSeek }: SessionBarProps) {
  const only = alone ? session : null;
  const first = only?.first ?? 1;
  const last = only?.last ?? Math.max(1, total);
  const length = last - first + 1;
  const at = Math.min(length, Math.max(0, n - first + 1));
  const drawn = useMemo(() => strips(runs, first, last), [runs, first, last]);
  const segments = only !== null ? [only] : spans;
  const inside = (index: number) => index >= first && index <= last;
  return (
    <div className={css.track} data-rp-track="" style={{ "--at": share(at, length) } as CSSProperties}>
      <div className={css.bar} aria-hidden="true">
        {segments.map((s) => {
          const size = s.last - s.first + 1;
          return (
            <span key={s.number} className={css.segment} data-shade={(s.number - 1) % 3} data-here={session?.number === s.number ? "" : undefined}
              style={{ left: share(s.first - first, length), width: share(size, length) }}>
              <i style={{ width: share(Math.min(size, Math.max(0, n - s.first + 1)), size) }} />
              <b>{s.number}</b>
              <small>{sessionDate(s.startedAt)}</small>
            </span>
          );
        })}
        <svg className={css.kinds} viewBox={`0 0 ${length} 1`} preserveAspectRatio="none" focusable="false">
          {drawn.map((path) => <path key={path.kind} d={path.d} data-tone={path.kind} data-off={filter !== null && filter !== path.kind ? "" : undefined} />)}
        </svg>
        {loop !== null && loop.to >= first && loop.from <= last && (
          <span className={css.loop} data-rp-loop="" style={{ left: share(Math.max(first, loop.from) - first, length), width: share(Math.min(last, loop.to) - Math.max(first, loop.from) + 1, length) }} />
        )}
        {bookmarks.filter(inside).map((b) => <span key={b} className={css.mark} style={{ left: share(b - first + 0.5, length) }} />)}
        {submitted !== null && inside(total) && <span className={css.submitted} style={{ left: "100%" }} title={km.submitted(submitted)} />}
        <span className={css.head} />
      </div>
      <input type="range" className={css.range} min={first} max={last} value={Math.min(last, Math.max(first, n))} disabled={total === 0}
        aria-label={only === null ? tm.slider : tm.sliderSession(only.number)}
        aria-valuetext={tm.valueText(n, total, session?.number ?? null, held || kind === null ? null : kindTitle(kind))}
        onChange={(e) => onSeek(Number(e.currentTarget.value))} />
    </div>
  );
}
