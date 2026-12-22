"use client";

// The track of the replay (REPRODUKCIJA-IZGLED-2): the sessions as segments of one bar in change order, the kinds of the
// changes under them, and one slider over it all. It shows the whole record or, on request, the session the replay is in.
// Positions are changes, never time: the record has no time of a single change.
import { Fragment, useMemo, type CSSProperties } from "react";

import { kindTitle, LOOK_KINDS, type KindRun, type LookKind } from "./kinds";
import { sessionDate, sessionDay, type SessionSpan } from "./model";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import css from "./SessionBar.module.css";

export type Loop = { from: number; to: number };

export type SessionBarProps = {
  spans: readonly SessionSpan[]; runs: readonly KindRun[];
  n: number; total: number; held: boolean;
  /** The session the replay is in, and whether the track shows only that one. */
  session: SessionSpan | null; alone: boolean;
  kind: LookKind | null; filter: ReadonlySet<LookKind>;
  bookmarks: readonly number[]; submitted: number | null; loop: Loop | null;
  onSeek: (change: number) => void;
};

/** With more changes than this on the track, the hairline between two of them would leave nothing of the change itself. */
const APART = 120;

const share = (part: number, of: number): string => `${(100 * part) / Math.max(1, of)}%`;

/** The kinds that change no text: drawn first and faint. */
const QUIET: readonly LookKind[] = ["format", "paragraph"];

/** One path for each kind over the changes `first` to `last`; a run is a filled box as wide as its changes. */
function strips(runs: readonly KindRun[], first: number, last: number) {
  const paths = new Map<LookKind, string>();
  for (const run of runs) {
    const from = Math.max(first, run.first);
    const to = Math.min(last, run.last);
    if (from <= to) paths.set(run.kind, `${paths.get(run.kind) ?? ""}M${from - first} 0h${to - from + 1}v1h-${to - from + 1}z`);
  }
  // A step that changes no text (a new paragraph, a format) is drawn first and typing next, so a single paste among
  // thousands of keys is never covered.
  return [...QUIET, ...LOOK_KINDS.filter((kind) => !QUIET.includes(kind))].flatMap((kind) => (paths.has(kind) ? [{ kind, d: paths.get(kind)! }] : []));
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
  // The year is said only when the sessions do not share it; the slider's own words always have the whole date.
  const oneYear = new Set(spans.map((s) => new Date(s.startedAt).getUTCFullYear())).size <= 1;
  return (
    <div className={css.track} data-rp-track="" style={{ "--at": share(at, length) } as CSSProperties}>
      <div className={css.bar} aria-hidden="true">
        {segments.map((s) => {
          const size = s.last - s.first + 1;
          const here = session?.number === s.number ? "" : undefined;
          const box = { "--from": share(s.first - first, length), "--size": share(size, length) } as CSSProperties;
          return (
            <Fragment key={s.number}>
              <span className={css.segment} data-shade={(s.number - 1) % 3} data-here={here} style={box}>
                <i style={{ width: share(Math.min(size, Math.max(0, n - s.first + 1)), size) }} />
                <b>{only === null ? s.number : m.markerLabel(s.number)}</b>
              </span>
              <span className={css.date} data-here={here} style={box}><small>{oneYear ? sessionDay(s.startedAt) : sessionDate(s.startedAt)}</small></span>
            </Fragment>
          );
        })}
        <svg className={css.kinds} viewBox={`0 0 ${length} 1`} preserveAspectRatio="none" focusable="false">
          {drawn.map((path) => <path key={path.kind} d={path.d} data-tone={path.kind} data-off={filter.size > 0 && !filter.has(path.kind) ? "" : undefined} />)}
        </svg>
        {length <= APART && <span className={css.apart} data-many={length > 60 ? "" : undefined} style={{ "--one": share(1, length) } as CSSProperties} />}
        {loop !== null && loop.to >= first && loop.from <= last && (
          <span className={css.loop} data-rp-loop="" style={{ left: share(Math.max(first, loop.from) - first, length), width: share(Math.min(last, loop.to) - Math.max(first, loop.from) + 1, length) }} />
        )}
        {bookmarks.filter(inside).map((b) => <span key={b} className={css.mark} style={{ left: share(b - first + 1, length) }} />)}
        {submitted !== null && inside(total) && <span className={css.submitted} style={{ left: "100%" }} title={km.submitted(submitted)} />}
        <span className={css.head} />
      </div>
      <input type="range" className={css.range} min={first} max={last} value={Math.min(last, Math.max(first, n))} disabled={total === 0}
        aria-label={only === null ? tm.slider : tm.sliderSession(only.number)}
        aria-valuetext={tm.valueText(n, total, session === null ? null : { number: session.number, date: sessionDate(session.startedAt) }, held || kind === null ? null : kindTitle(kind))}
        onChange={(e) => onSeek(Number(e.currentTarget.value))} />
    </div>
  );
}
