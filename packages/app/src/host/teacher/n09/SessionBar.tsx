"use client";

// The track of the replay, copied from the approved prototype (`.traka`): the sessions as segments of one bar in change order,
// the kinds of the changes under them, and one slider over it all. It shows the whole record or, on request, the session the
// replay is in. Positions are changes, never time: the record has no time of a single change.
import { Fragment, useMemo, type CSSProperties } from "react";

import { kindClass, kindTitle, LOOK_KINDS, type KindRun, type LookKind } from "./kinds";
import { sessionDate, sessionDay, type SessionSpan } from "./model";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";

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
/** The three tones of the sessions, in turn. */
const tone = (number: number): string => `var(--s${(number - 1) % 3})`;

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
    <div className="traka" data-rp-track="">
      <div aria-hidden="true">
        {segments.map((s) => {
          const size = s.last - s.first + 1;
          const here = session?.number === s.number ? " tu" : "";
          const left = share(s.first - first, length);
          const width = share(size, length);
          return (
            <Fragment key={s.number}>
              <span className={`seg${here}`} style={{ "--c": tone(s.number), left, width: `max(1px, calc(${width} - 3px))` } as CSSProperties}>
                <i style={{ width: share(Math.min(size, Math.max(0, n - s.first + 1)), size) }} />
                <b>{only === null ? s.number : m.markerLabel(s.number)}</b>
              </span>
              <span className={`ime${here}`} style={{ left, width: `max(0px, calc(${width} - 8px))` }}><small>{oneYear ? sessionDay(s.startedAt) : sessionDate(s.startedAt)}</small></span>
            </Fragment>
          );
        })}
        <svg viewBox={`0 0 ${length} 1`} preserveAspectRatio="none" focusable="false">
          {drawn.map((path) => <path key={path.kind} d={path.d} data-tone={path.kind}
            className={`${kindClass(path.kind)}${filter.size > 0 && !filter.has(path.kind) ? " tiho" : ""}`} />)}
        </svg>
        {length <= APART && <span className="raz" data-many={length > 60 ? "" : undefined} style={{ "--one": share(1, length) } as CSSProperties} />}
        {loop !== null && loop.to >= first && loop.from <= last && (
          <span className="petlja" data-rp-loop="" style={{ left: share(Math.max(first, loop.from) - first, length), width: `calc(${share(Math.min(last, loop.to) - Math.max(first, loop.from) + 1, length)} - 3px)` }} />
        )}
        {bookmarks.filter(inside).map((b) => <span key={b} className="ozn" style={{ left: `calc(${share(b - first + 1, length)} - 2px)` }} />)}
        {submitted !== null && inside(total) && <span className="ozn" style={{ left: "calc(100% - 2px)" }} title={km.submitted(submitted)} />}
        <span className="glava" style={{ left: `min(${share(at, length)}, calc(100% - 3px))` }} />
      </div>
      <input type="range" className="klizac" min={first} max={last} value={Math.min(last, Math.max(first, n))} disabled={total === 0}
        aria-label={only === null ? tm.slider : tm.sliderSession(only.number)}
        aria-valuetext={tm.valueText(n, total, session === null ? null : { number: session.number, date: sessionDate(session.startedAt) }, held || kind === null ? null : kindTitle(kind))}
        onChange={(e) => onSeek(Number(e.currentTarget.value))} />
    </div>
  );
}

/** The rows of the sessions under the track (`.staza`): each session in its own row, where it lies in the whole record. */
export function SessionRows({ spans, n, total, session, onPick }: {
  spans: readonly SessionSpan[]; n: number; total: number; session: SessionSpan | null; onPick: (session: number) => void;
}) {
  return <div role="group" aria-label={tm.lanes}>{spans.map((s) => {
    const here = session?.number === s.number;
    return (
      <button key={s.number} type="button" className={here ? "staza tu" : "staza"} aria-current={here ? "step" : undefined} onClick={() => onPick(s.number)}>
        <span>{m.markerLabel(s.number)}, {sessionDate(s.startedAt)}</span>
        <span aria-hidden="true">
          <i style={{ "--c": tone(s.number), left: share(s.first - 1, total), width: share(s.last - s.first + 1, total) } as CSSProperties} />
          {here && <em style={{ left: share(n, total) }} />}
        </span>
      </button>
    );
  })}</div>;
}
