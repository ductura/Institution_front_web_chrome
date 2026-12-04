// PRIKAZ-RADA-GRAF (Daniel 4. 12. 2026.): pure rules of "Kako je rad nastao", the sessions of the record as a
// timeline the teacher clicks. Duration, words per session, words per minute and the share of the work are shown at
// Daniel's request; D-317 allows them as a fact, not a verdict. No network call here.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import { ORIGIN_KINDS, type OriginComposition, type OriginKind } from "../provenance/origin";

type Items = ProcessSummaryV1["sessions"]["items"];
type Listed = ProcessSummaryV1["pastes"]["listed"];

export type SessionRow = {
  readonly index: number;
  readonly from: string;
  readonly to: string;
  /** "2. 11." in Zagreb time. */
  readonly day: string;
  /** "14:05 – 15:10" in Zagreb time. */
  readonly time: string;
  readonly minutes: number;
  /** Minutes since the end of the previous session; null for the first. */
  readonly pauseBefore: number | null;
  /** Words written in the session; null while the server does not give them. */
  readonly words: number | null;
  readonly perMinute: number | null;
  /** Listed pastes whose minute falls inside the session. */
  readonly pastes: Listed;
  /** 1..10 of the largest session: by words when every session has them, otherwise by minutes. */
  readonly level: number;
  /** 1..10 of the longest session by minutes: the bar's width on the time axis. */
  readonly dur: number;
  /** 0..6, the room before the session on the time axis: none under an hour, then growing slowly up to weeks. */
  readonly gap: number;
};

/** The room a pause takes on the time axis; slow growth so one long pause does not empty the chart. */
export function gapOf(minutes: number | null): number {
  if (minutes === null || minutes < 60) return 0;
  return minutes < 180 ? 1 : minutes < 720 ? 2 : minutes < 1440 ? 3 : minutes < 2880 ? 4 : minutes < 7200 ? 5 : 6;
}

export type Totals = {
  /** Calendar days from the first to the last session, both included. */
  readonly days: number;
  readonly minutes: number;
  readonly words: number | null;
  readonly perMinute: number | null;
};

const two = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => { const w = zagrebWall(ms); return `${two(w.hour)}:${two(w.minute)}`; };
const dayKey = (ms: number) => { const w = zagrebWall(ms); return Date.UTC(w.year, w.month - 1, w.day); };
const rate = (words: number | null, minutes: number) => (words === null || minutes <= 0 ? null : Math.round(words / minutes));

/** The sessions oldest first; `words[i]` belongs to `items[i]` when given. Spans that cannot be read are left out. */
export function sessionRows(items: Items, listed: Listed, words: readonly (number | null)[] | null = null): readonly SessionRow[] {
  const read = items.flatMap((s, i) => {
    const from = zagrebEpochMs(s.from), to = zagrebEpochMs(s.to);
    return from === null || to === null || to < from ? [] : [{ s, from, to, words: words?.[i] ?? null }];
  }).sort((a, b) => a.from - b.from);
  const byWords = read.length > 0 && read.every((r) => r.words !== null);
  const size = (r: (typeof read)[number]) => (byWords ? r.words! : Math.max(1, Math.round((r.to - r.from) / 60_000)));
  const top = Math.max(1, ...read.map(size));
  const mins = (r: (typeof read)[number]) => Math.max(1, Math.round((r.to - r.from) / 60_000));
  const longest = Math.max(1, ...read.map(mins));
  return read.map((r, index, all) => {
    const prev = index === 0 ? null : all[index - 1]!;
    const w = zagrebWall(r.from);
    const minutes = mins(r);
    const pauseBefore = prev === null ? null : Math.max(0, Math.round((r.from - prev.to) / 60_000));
    const pastes = listed.filter((p) => {
      const at = zagrebEpochMs(p.at.from);
      return at !== null && at >= r.from && at <= r.to;
    });
    return {
      index, from: r.s.from, to: r.s.to, day: `${w.day}. ${w.month}.`, time: `${clock(r.from)} – ${clock(r.to)}`,
      minutes, pauseBefore, words: r.words, perMinute: rate(r.words, minutes), pastes,
      level: Math.max(1, Math.round((size(r) / top) * 10)),
      dur: Math.max(1, Math.round((minutes / longest) * 10)), gap: gapOf(pauseBefore),
    };
  });
}

export type ShareSegment = { readonly kind: OriginKind; readonly from: number; readonly width: number };

/** The shares of the work as one bar: each kind's start and width in percent, in the screen's order, summing to 100. */
export function shareSegments(c: OriginComposition): readonly ShareSegment[] {
  const parts = ORIGIN_KINDS.flatMap((kind) => {
    const s = c.shares.find((x) => x.kind === kind);
    return s === undefined || s.codePoints <= 0 ? [] : [{ kind, points: s.codePoints }];
  });
  const all = parts.reduce((n, p) => n + p.points, 0);
  let from = 0;
  return parts.map((p) => {
    const width = Math.round((p.points / all) * 1000) / 10;
    const segment = { kind: p.kind, from, width };
    from = Math.round((from + width) * 10) / 10;
    return segment;
  });
}

export function totals(rows: readonly SessionRow[]): Totals | null {
  if (rows.length === 0) return null;
  const first = zagrebEpochMs(rows[0]!.from)!, last = zagrebEpochMs(rows[rows.length - 1]!.to)!;
  const minutes = rows.reduce((n, r) => n + r.minutes, 0);
  const words = rows.every((r) => r.words !== null) ? rows.reduce((n, r) => n + r.words!, 0) : null;
  return { days: Math.round((dayKey(last) - dayKey(first)) / 86_400_000) + 1, minutes, words, perMinute: rate(words, minutes) };
}

/** A pause as "45 min", "3 h 05 min" or "2 dana 4 h"; days and hours only once it is a day or longer. */
export function pauseText(minutes: number): string {
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60), m = minutes % 60;
  if (d === 0) return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")} min`;
  const days = d % 10 === 1 && d % 100 !== 11 ? `${d} dan` : `${d} dana`;
  return h === 0 ? days : `${days} ${h} h`;
}

export type SessionRhythm = { readonly bursts: number; readonly keys: number; readonly medianGapMs: number | null };
type Burst = { readonly gapsMs: readonly number[]; readonly recordedAt: string };

/** The typing bursts whose time falls inside each session, as the number of bursts and keys and the median gap. */
export function rhythmOf(rows: readonly SessionRow[], bursts: readonly Burst[]): readonly SessionRhythm[] {
  return rows.map((r) => {
    const from = zagrebEpochMs(r.from)!, to = zagrebEpochMs(r.to)! + 60_000;
    const inside = bursts.filter((b) => { const t = zagrebEpochMs(b.recordedAt); return t !== null && t >= from && t < to; });
    const gaps = inside.flatMap((b) => b.gapsMs).filter((g) => Number.isFinite(g) && g >= 0).sort((a, b) => a - b);
    const mid = gaps.length === 0 ? null : gaps.length % 2 === 1 ? gaps[(gaps.length - 1) / 2]! : (gaps[gaps.length / 2 - 1]! + gaps[gaps.length / 2]!) / 2;
    return { bursts: inside.length, keys: gaps.length, medianGapMs: mid === null ? null : Math.round(mid) };
  });
}
