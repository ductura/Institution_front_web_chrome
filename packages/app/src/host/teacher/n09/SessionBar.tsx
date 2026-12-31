"use client";

// The track of the replay, copied from the approved prototype (`.traka`, `crtajTraku`): the sessions as segments of one bar in
// change order, the kinds of the changes under them, and one slider over it all. It shows the changes that are replayed (the
// whole work, a chapter, a paragraph) or, on request, only the session the replay is in. Positions are changes, never time:
// the record has no time of a single change.
import { Fragment, useMemo, useSyncExternalStore, type CSSProperties } from "react";

import { zagrebWall } from "@/lib/i18n/zagreb";

import { kindClass, kindTitle, LOOK_KINDS, type LookKind } from "./kinds";
import { sessionAt, sessionDate, sessionDay, type SessionSpan } from "./model";
import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import type { Submissions } from "./submissions";

export type Loop = { from: number; to: number };

export type SessionBarProps = {
  /** The changes that are replayed, in order; the kind of every change of the record. */
  steps: readonly number[]; kinds: ReadonlyMap<number, LookKind>;
  spans: readonly SessionSpan[];
  n: number; total: number; held: boolean;
  marked?: string; onTrackFocus?: (focused: boolean) => void;
  /** The session the replay is in, and whether the track shows only that one. */
  session: SessionSpan | null; alone: boolean;
  filter: ReadonlySet<LookKind>;
  bookmarks: readonly number[]; loop: Loop | null;
  /** The number of the submitted version by the change it ends with. */
  sent: Submissions;
  onSeek: (change: number) => void;
};

/** Above this many changes the kinds are one shape each: the prototype's one element for each change would be thousands. */
const APART = 120;
/** Above this many sessions a name that does not fit is left out, so a number is never cut in half. */
const CROWDED = 12;

/** The widths under which the style sheet hides a crowded segment's number and its day (`.gusto`, `@container`). */
const NUMBER_HIDDEN = 18;
const DAY_HIDDEN = 38;
const resized = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};
const share = (part: number, of: number): string => `${(100 * part) / Math.max(1, of)}%`;
/** The three tones of the sessions, in turn. */
const tone = (number: number | null): string => `var(--s${((number ?? 1) - 1) % 3})`;

type Run = { span: SessionSpan | null; from: number; to: number };

/** The neighbouring changes of one session, by their place among the changes replayed. */
function sessionRuns(steps: readonly number[], spans: readonly SessionSpan[]): Run[] {
  const runs: Run[] = [];
  steps.forEach((step, i) => {
    const last = runs[runs.length - 1];
    if (last !== undefined && (last.span === null ? sessionAt(spans, step) === null : step <= last.span.last)) last.to = i + 1;
    else runs.push({ span: sessionAt(spans, step), from: i, to: i + 1 });
  });
  return runs;
}

/** The kinds that change no text: drawn first and faint. */
const QUIET: readonly LookKind[] = ["format", "paragraph"];

/** One path for each kind over the places `from` to `to`; a run is a filled box as wide as its changes. */
function strips(steps: readonly number[], kinds: ReadonlyMap<number, LookKind>, from: number, to: number) {
  const paths = new Map<LookKind, string>();
  for (let i = from; i < to;) {
    const kind = kinds.get(steps[i]!) ?? "type";
    let j = i;
    while (j < to && (kinds.get(steps[j]!) ?? "type") === kind) j++;
    paths.set(kind, `${paths.get(kind) ?? ""}M${i - from} 0h${j - i}v1h-${j - i}z`);
    i = j;
  }
  // A step that changes no text (a new paragraph, a format) is drawn first and typing next, so a single paste among
  // thousands of keys is never covered.
  return [...QUIET, ...LOOK_KINDS.filter((kind) => !QUIET.includes(kind))].flatMap((kind) => (paths.has(kind) ? [{ kind, d: paths.get(kind)! }] : []));
}

export function SessionBar({ marked, onTrackFocus, steps, kinds, spans, n, total, held, session, alone, filter, bookmarks, sent, loop, onSeek }: SessionBarProps) {
  const runs = useMemo(() => sessionRuns(steps, spans), [steps, spans]);
  const only = alone && session !== null ? runs.find((run) => run.span?.number === session.number) ?? null : null;
  const from = only?.from ?? 0;
  const to = only?.to ?? steps.length;
  const length = Math.max(1, to - from);
  /** How many of the changes replayed are done. */
  const done = useMemo(() => { let i = 0; while (i < steps.length && steps[i]! <= n) i++; return i; }, [steps, n]);
  const x = (i: number) => share(i - from, length);
  const at = Math.min(to, Math.max(from, done));
  const shown = steps.slice(from, to);
  const drawn = useMemo(() => (to - from > APART ? strips(steps, kinds, from, to) : null), [steps, kinds, from, to]);
  // The year is said only when the sessions do not share it; the slider's own words always have the whole date.
  const oneYear = new Set(spans.map((s) => zagrebWall(Date.parse(s.startedAt)).year)).size <= 1;
  const day = (span: SessionSpan) => (oneYear ? sessionDay(span.startedAt) : sessionDate(span.startedAt));
  const crowded = runs.length > CROWDED;
  // The track is never wider than the window, so a part that cannot fit its name even in the window's width is one whose
  // name the style sheet hides. Hundreds of such hidden parts would be restyled at every jump, so they are left out.
  const widest = useSyncExternalStore(resized, () => window.innerWidth, () => Infinity);
  const marks = new Set([...bookmarks, ...sent.keys()]);
  const quiet = (kind: LookKind) => (filter.size > 0 && !filter.has(kind) ? " tiho" : "");
  const loopFrom = loop === null ? -1 : steps.findIndex((s) => s >= loop.from);
  const loopTo = loop === null ? -1 : steps.findLastIndex((s) => s <= loop.to);
  const kind = held || n < 1 ? null : kinds.get(n) ?? null;
  return (
    <div className="traka" data-rp-track="">
      <div aria-hidden="true" className={crowded ? "gusto" : undefined}>
        {(only !== null ? [only] : runs).map((run) => {
          const here = run.span !== null && session?.number === run.span.number ? " tu" : "";
          const left = x(run.from);
          const width = share(run.to - run.from, length);
          const most = (widest * (run.to - run.from)) / length;
          const filled = Math.min(run.to, Math.max(run.from, done)) - run.from;
          return (
            <Fragment key={run.from}>
              <span className={`seg${here}`} style={{ "--c": tone(run.span?.number ?? null), left, width: `calc(${width} - 3px)` } as CSSProperties}>
                {(!crowded || filled > 0) && <i style={{ width: share(filled, run.to - run.from) }} />}
                {run.span !== null && (!crowded || most > NUMBER_HIDDEN) && <b>{only === null ? run.span.number : m.markerLabel(run.span.number)}</b>}
              </span>
              {run.span !== null && (!crowded || most > DAY_HIDDEN) && <span className={`ime${here}`} style={{ left, width: `calc(${width} - 8px)` }}>{crowded ? <small>{day(run.span)}</small> : day(run.span)}</span>}
            </Fragment>
          );
        })}
        {drawn === null
          ? shown.map((step, i) => {
            const k = kinds.get(step) ?? "type";
            return <span key={step} className={`vr ${kindClass(k)}${quiet(k)}`} data-tone={k} style={{ left: share(i, length), width: `calc(${100 / length}% - 1px)` }} />;
          })
          : <svg viewBox={`0 0 ${length} 1`} preserveAspectRatio="none" focusable="false">
            {drawn.map((path) => <path key={path.kind} d={path.d} data-tone={path.kind} className={`${kindClass(path.kind)}${quiet(path.kind)}`} />)}
          </svg>}
        {shown.flatMap((step, i) => (marks.has(step) ? [<span key={step} className="ozn" data-submitted={sent.get(step)} style={{ left: `calc(${share(i + 1, length)} - 2px)` }} />] : []))}
        {loopFrom >= 0 && loopTo >= loopFrom && loopFrom < to && loopTo >= from && (
          <span className="petlja" data-rp-loop="" style={{ left: x(Math.max(from, loopFrom)), width: `calc(${share(Math.min(to, loopTo + 1) - Math.max(from, loopFrom), length)} - 3px)` }} />
        )}
        <span className="glava" style={{ left: `min(${x(at)}, calc(100% - 3px))` }} />
      </div>
      <input type="range" min={from + 1} max={Math.max(from + 1, to)} value={Math.max(from + 1, at)} disabled={steps.length === 0}
        aria-label={only === null ? tm.slider : tm.sliderSession(only.span!.number)}
        onFocus={() => onTrackFocus?.(true)} onBlur={() => onTrackFocus?.(false)}
        aria-valuetext={tm.valueText(n, total, session === null ? null : { number: session.number, date: sessionDate(session.startedAt) }, kind === null ? null : marked ?? kindTitle(kind))}
        onInput={(e) => { const step = steps[Number(e.currentTarget.value) - 1]; if (step !== undefined) onSeek(step); }} />
    </div>
  );
}

/** The rows of the sessions under the track (`.staza`): each session in its own row, where it lies among the changes replayed. */
export function SessionRows({ steps, spans, n, session, onPick }: {
  steps: readonly number[]; spans: readonly SessionSpan[]; n: number; session: SessionSpan | null; onPick: (session: number) => void;
}) {
  const runs = useMemo(() => sessionRuns(steps, spans), [steps, spans]);
  const done = steps.filter((s) => s <= n).length;
  return runs.map((run) => {
    if (run.span === null) return null;
    const here = session?.number === run.span.number;
    const { number, startedAt } = run.span;
    return (
      <button key={number} type="button" className={here ? "staza tu" : "staza"} aria-current={here ? "step" : undefined} onClick={() => onPick(number)}>
        <span>{m.markerLabel(number)}, {sessionDate(startedAt)}</span>
        <span aria-hidden="true">
          <i style={{ "--c": tone(number), left: share(run.from, steps.length), width: share(run.to - run.from, steps.length) } as CSSProperties} />
          {here && <em style={{ left: share(done, steps.length) }} />}
        </span>
      </button>
    );
  });
}