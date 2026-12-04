// PRIKAZ-RADA-GRAF (Daniel 4. 12. 2026.): pure rules of "Kako je rad nastao", the sessions of the record as a
// timeline the teacher clicks. Duration, words per session, words per minute and the share of the work are shown at
// Daniel's request; D-317 allows them as a fact, not a verdict. No network call here.
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";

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
  /** Words written in the session; null while the server does not give them. */
  readonly words: number | null;
  readonly perMinute: number | null;
  /** Listed pastes whose minute falls inside the session. */
  readonly pastes: Listed;
  /** 1..10 of the largest session: by words when every session has them, otherwise by minutes. */
  readonly level: number;
};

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
  return read.map((r, index) => {
    const w = zagrebWall(r.from);
    const minutes = Math.max(1, Math.round((r.to - r.from) / 60_000));
    const pastes = listed.filter((p) => {
      const at = zagrebEpochMs(p.at.from);
      return at !== null && at >= r.from && at <= r.to;
    });
    return {
      index, from: r.s.from, to: r.s.to, day: `${w.day}. ${w.month}.`, time: `${clock(r.from)} – ${clock(r.to)}`,
      minutes, words: r.words, perMinute: rate(r.words, minutes), pastes,
      level: Math.max(1, Math.round((size(r) / top) * 10)),
    };
  });
}

export function totals(rows: readonly SessionRow[]): Totals | null {
  if (rows.length === 0) return null;
  const first = zagrebEpochMs(rows[0]!.from)!, last = zagrebEpochMs(rows[rows.length - 1]!.to)!;
  const minutes = rows.reduce((n, r) => n + r.minutes, 0);
  const words = rows.every((r) => r.words !== null) ? rows.reduce((n, r) => n + r.words!, 0) : null;
  return { days: Math.round((dayKey(last) - dayKey(first)) / 86_400_000) + 1, minutes, words, perMinute: rate(words, minutes) };
}
