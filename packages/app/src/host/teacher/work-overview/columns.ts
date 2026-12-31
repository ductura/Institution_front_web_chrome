// The columns of "Kako je rad nastao": what each session shows, from the sessions the page already reads and, once the record is
// verified, from its words by kind. Pure. A session whose words are not known is drawn by its minutes, never by a guess.
import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { SessionRow } from "../n06/timeline-model";
import { numbersOf, type SessionGroup } from "../../shared/session-groups/groups";
import { MIX_KINDS, sessionKeys, type MixKind, type SessionMix } from "./session-mix";

export type EventKind = "paste" | "import" | "assistant" | "restore" | "review" | "submitted";
/** A version the student sent: the newest one was submitted, every other one went for review. */
export type SentMark = { readonly kind: "review" | "submitted"; readonly at: string };
export type KeyMinute = { readonly kind: "import" | "ai-transfer"; readonly at: string };
export type Column = {
  /** The place among the columns; for a session its place in the work. */
  readonly index: number;
  /** "4", or "14–27" for a period; empty for a period without a session. */
  readonly number: string;
  /** Under the column; `label` is the whole period. */
  readonly day: string;
  readonly label: string;
  readonly sessions: number;
  readonly minutes: number;
  /** Whole days without a session before this one, where there are enough of them to say. */
  readonly pause?: number;
  /** Null while the server does not give them. */
  readonly words: number | null;
  readonly events: readonly EventKind[];
  /** How many times each of `events` happened, in their order. */
  readonly counts: readonly number[];
  /** The parts from the bottom up; null while the record is not read or cannot be: the column then has one plain part. */
  readonly parts: readonly { readonly kind: MixKind; readonly words: number }[] | null;
  readonly removed: number;
  /** Where the replay finds the session; null while the record is not read. */
  readonly first: number | null;
  /** Percent of the tallest column. */
  readonly height: number;
  /** Taller than the chart shows: its own figure stands above it. */
  readonly cut: boolean;
  /** Percent of the largest removal; 0 for none. */
  readonly depth: number;
};

/** The same columns against each other alone, as in a window that shows only some of them. */
export function rescaled(columns: readonly Column[], by: "words" | "minutes"): readonly Column[] {
  const up = scaled(columns.map((c) => sizeOf(c, by))), down = scaled(columns.map((c) => c.removed));
  return columns.map((c, i) => ({ ...c, height: up[i]!.height, cut: up[i]!.cut, depth: down[i]!.height }));
}

/** What the height of a column stands for. */
export const sizeOf = (c: Pick<Column, "words" | "minutes" | "parts">, by: "words" | "minutes"): number =>
  by === "minutes" ? c.minutes : c.words ?? c.parts?.reduce((n, p) => n + p.words, 0) ?? 0;

const EVENTS: readonly EventKind[] = ["import", "paste", "assistant", "restore", "review", "submitted"];

/** From how many days without a session the break is marked between two columns. */
const PAUSE_FROM = 3;

/** Whole calendar days in Zagreb between the end of one session and the start of the next; a day without writing is no fault. */
export function daysBetween(end: string, start: string): number {
  const day = (iso: string): number => {
    const ms = zagrebEpochMs(iso);
    if (ms === null) return Number.NaN;
    const w = zagrebWall(ms);
    return Date.UTC(w.year, w.month - 1, w.day) / 86_400_000;
  };
  return Math.max(0, day(start) - day(end) - 1) || 0;
}

const within = (row: SessionRow, iso: string): boolean => {
  const at = Date.parse(iso);
  return at >= Date.parse(row.from) && at <= Date.parse(row.to);
};

/** The session a version was sent from: the last one that had begun by then (the server names the minute, not the second). */
const sentFrom = (rows: readonly SessionRow[], at: string): number => {
  const end = Date.parse(at) + 59_999;
  return rows.reduce((last, row, i) => (Date.parse(row.from) <= end ? i : last), -1);
};

/** The parts brought down to `total`, each by the same share; what rounding leaves goes to those that lost the most by it. */
function fitted(parts: readonly { readonly kind: MixKind; readonly words: number }[], total: number) {
  const sum = parts.reduce((n, p) => n + p.words, 0);
  if (sum <= total) return parts;
  const exact = parts.map((p) => (p.words * total) / sum), down = exact.map(Math.floor);
  const lost = exact.map((x, i) => ({ i, by: x - down[i]! })).sort((a, b) => b.by - a.by);
  for (const { i } of lost.slice(0, total - down.reduce((n, x) => n + x, 0))) down[i]! += 1;
  return parts.map((p, i) => ({ kind: p.kind, words: down[i]! })).filter((p) => p.words > 0);
}

/**
 * The top of the chart. A tenth of the columns at most, and only ones more than twice as tall as the next, may reach over it, so
 * one huge paste or one very long session does not press all the others flat.
 */
export function topOf(sizes: readonly number[]): number {
  const down = [...sizes].sort((a, b) => b - a), next = down[Math.max(1, Math.floor(sizes.length / 10))] ?? 0;
  const tallest = Math.max(1, down[0] ?? 0);
  return sizes.length >= 5 && next > 0 && tallest > 2 * next ? next * 1.25 : tallest;
}
const scaled = (sizes: readonly number[]) => { const top = topOf(sizes); return sizes.map((size) => ({ height: Math.min(100, (size / top) * 100), cut: size > top })); };

/**
 * The server's count of words is the one the page states, so the parts always add up to it and what was taken out is its own
 * figure (`removed`, by the order of `rows`): the paragraphs of the record hold neither notes nor the breaks of a line.
 */
export function columnsOf(rows: readonly SessionRow[], mixes: ReadonlyMap<string, SessionMix> | null, keys: readonly KeyMinute[], removed: readonly (number | null)[] = [], sent: readonly SentMark[] = []): { readonly columns: readonly Column[]; readonly by: "words" | "minutes" } {
  const names = sessionKeys(rows.map((row) => row.from));
  const mixed = rows.map((row, i) => {
    const mix = mixes?.get(names[i]!) ?? null;
    if (mix === null) return { parts: null, first: null, removed: removed[i] ?? 0, words: row.words };
    const sum = MIX_KINDS.reduce((n, kind) => n + mix.added[kind], 0);
    // What the server counts and the paragraphs do not hold (a footnote, a table) is no typing: it goes with the other input.
    const rest = Math.max(0, (row.words ?? 0) - sum);
    const parts = MIX_KINDS.flatMap((kind) => {
      const words = mix.added[kind] + (kind === "other" ? rest : 0);
      return words > 0 ? [{ kind, words }] : [];
    });
    return { parts: row.words === null ? parts : fitted(parts, row.words), first: mix.first, removed: removed[i] ?? mix.removed, words: row.words ?? sum };
  });
  const by = mixed.every((m) => m.words !== null) ? "words" : "minutes";
  const sizes = mixed.map((m, i) => (by === "words" ? m.words! : rows[i]!.minutes));
  const from = sent.map((mark) => ({ kind: mark.kind, row: sentFrom(rows, mark.at) }));
  const up = scaled(sizes), down = scaled(mixed.map((m) => m.removed));
  return {
    by,
    columns: rows.map((row, i) => {
      const key = (kind: KeyMinute["kind"]) => keys.filter((k) => k.kind === kind && within(row, k.at)).length;
      const marks = (kind: SentMark["kind"]) => from.filter((x) => x.kind === kind && x.row === i).length;
      const times: Record<EventKind, number> = { import: key("import"), paste: row.pastes.length, assistant: key("ai-transfer"), restore: row.restored ? 1 : 0, review: marks("review"), submitted: marks("submitted") };
      const events = EVENTS.filter((e) => times[e] > 0);
      const pause = i === 0 ? 0 : daysBetween(rows[i - 1]!.to, row.from);
      return { ...(pause >= PAUSE_FROM ? { pause } : {}), index: i, number: `${i + 1}`, day: row.day, label: row.day, sessions: 1, minutes: row.minutes, words: row.words, events, counts: events.map((e) => times[e]),
        parts: mixed[i]!.parts, first: mixed[i]!.first, removed: mixed[i]!.removed, height: up[i]!.height, cut: up[i]!.cut, depth: down[i]!.height };
    }),
  };
}

/** The columns of the periods: every figure is the sum of its sessions, so nothing is lost by putting them together. */
export function periodColumns(columns: readonly Column[], by: "words" | "minutes", groups: readonly SessionGroup[]): readonly Column[] {
  const sums = groups.map((group) => {
    const inside = group.sessions.map((i) => columns[i]!);
    const words = (kind: MixKind) => inside.reduce((n, c) => n + (c.parts?.find((p) => p.kind === kind)?.words ?? 0), 0);
    return {
      inside, minutes: inside.reduce((n, c) => n + c.minutes, 0), removed: inside.reduce((n, c) => n + c.removed, 0),
      words: inside.every((c) => c.words !== null) ? inside.reduce((n, c) => n + c.words!, 0) : null,
      parts: inside.every((c) => c.parts !== null) ? MIX_KINDS.flatMap((kind) => (words(kind) > 0 ? [{ kind, words: words(kind) }] : [])) : null,
    };
  });
  const up = scaled(sums.map((s) => sizeOf(s, by))), down = scaled(sums.map((s) => s.removed));
  const times = (inside: readonly Column[], e: EventKind) => inside.reduce((n, c) => n + (c.counts[c.events.indexOf(e)] ?? 0), 0);
  return sums.map(({ inside, ...sum }, i) => ({
    ...sum, index: i, number: numbersOf(groups[i]!), day: groups[i]!.short, label: groups[i]!.label, sessions: inside.length,
    events: EVENTS.filter((e) => times(inside, e) > 0), counts: EVENTS.map((e) => times(inside, e)).filter((n) => n > 0),
    first: inside.find((c) => c.first !== null)?.first ?? null, height: up[i]!.height, cut: up[i]!.cut, depth: down[i]!.height,
  }));
}
