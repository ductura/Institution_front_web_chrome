// "Kako je rad nastao" on the page of the replay: the columns of the sessions and, under them, what each session did in each
// chapter. Pure. The words are counted by the rule of the overview (`wordsBySegment`), so both pages show the same figures.
// Counts of recorded changes only (D-317): nothing here is a share, a rank or a verdict.
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { zagrebLocalMinute } from "@/lib/i18n/zagreb";

import { numbersOf, type SessionGroup, type SessionGroups } from "../../../shared/session-groups/groups";
import { periodColumns, rescaled, topOf, type Column, type EventKind } from "../../work-overview/columns";
import { MIX_KINDS, wordsBySegment, type MixKind } from "../../work-overview/session-mix";
import { GONE, type ChapterRow } from "../chapter-tracks";
import type { LookKind } from "../kinds";
import { sessionAt, sessionMinutes, type SessionSpan } from "../model";
import type { Histories } from "../video";

type Change = Pick<ReplayPlayerChange, "index" | "segment" | "blockIds"> & { source?: string; studio?: unknown };
type Words = Record<MixKind, number>;
type Sum = { readonly added: Words; removed: number };
const none = (): Sum => ({ added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0 }, removed: 0 });
const add = (to: Sum, from: Sum) => { for (const kind of MIX_KINDS) to.added[kind] += from.added[kind]; to.removed += from.removed; };
const partsOf = (sum: Sum) => MIX_KINDS.flatMap((kind) => (sum.added[kind] > 0 ? [{ kind, words: sum.added[kind] }] : []));

/** What one column did in one chapter. `first`: the change the replay opens at. */
export type Cell = {
  readonly parts: readonly { readonly kind: MixKind; readonly words: number }[];
  readonly removed: number;
  readonly first: number;
  readonly changes: number;
  /** Percent of the widest cell; a change of no words (a format, a picture) has none and is drawn as a dot. */
  readonly width: number;
};
export type GridRow = { readonly chapter: ChapterRow; readonly cells: readonly (Cell | null)[] };

/** The words of every session, by its place in `spans`. */
function bySession(histories: Histories, changes: readonly Change[], spans: readonly SessionSpan[], kinds: ReadonlyMap<number, LookKind>): readonly Sum[] {
  const sums = spans.map(none), segmentOf = new Map(changes.map((c) => [c.index, c.segment]));
  const place = new Map(changes.map((c) => [c.segment, spans.findIndex((s) => c.index >= s.first && c.index <= s.last)]));
  for (const [segment, words] of wordsBySegment(histories, segmentOf, kinds)) {
    const at = place.get(segment) ?? -1;
    if (at >= 0) add(sums[at]!, words);
  }
  return sums;
}

export type MadeInput = {
  readonly changes: readonly Change[];
  readonly spans: readonly SessionSpan[];
  readonly kinds: ReadonlyMap<number, LookKind>;
  readonly histories: Histories;
  /** The versions sent, by the change they were sent at. */
  readonly sent: ReadonlyMap<number, number>;
};

/** Counts Zagreb calendar dates, including both ends of the writing period. */
export function activityDays(spans: readonly SessionSpan[]): { active: number; elapsed: number } {
  const day = (instant: string) => Date.parse(zagrebLocalMinute(instant).slice(0, 10));
  const starts = spans.map((span) => day(span.startedAt));
  const active = new Set(starts.filter(Number.isFinite)).size;
  const first = starts[0];
  const last = spans.at(-1);
  if (first === undefined || last === undefined) return { active, elapsed: active };
  const started = starts.at(-1)!;
  const ended = day(last.endedAt);
  const end = Number.isFinite(ended) ? Math.max(started, ended) : started;
  return { active, elapsed: end >= first ? (end - first) / 86_400_000 + 1 : active };
}

/** One column for each session. The number is the one the session has everywhere in the replay. */
export function sessionColumns({ changes, spans, kinds, histories, sent }: MadeInput, groups: readonly SessionGroup[]): readonly Column[] {
  const sums = bySession(histories, changes, spans, kinds), newest = Math.max(...sent.values(), 0);
  return rescaled(spans.map((span, i): Column => {
    const own = changes.filter((c) => c.index >= span.first && c.index <= span.last);
    const versions = [...sent].filter(([step]) => sessionAt(spans, step) === span).map(([, version]) => version);
    const times: readonly (readonly [EventKind, number])[] = [
      ["import", own.filter(c => c.source === "import" && !c.studio).length],
      ["paste", own.filter((c) => kinds.get(c.index) === "paste").length], ["restore", own.filter((c) => kinds.get(c.index) === "restore").length],
      ["review", versions.filter((v) => v !== newest).length], ["submitted", versions.filter((v) => v === newest).length],
    ];
    const events = times.filter(([, n]) => n > 0), parts = partsOf(sums[i]!);
    return {
      index: i, number: `${span.number}`, day: groups[i]?.short ?? "", label: groups[i]?.label ?? "", sessions: 1, minutes: sessionMinutes(span) ?? 0,
      words: parts.reduce((n, p) => n + p.words, 0), events: events.map(([e]) => e), counts: events.map(([, n]) => n), parts, removed: sums[i]!.removed,
      first: span.first, height: 0, cut: false, depth: 0,
    };
  }), "words");
}

/** The columns of the chart: the sessions, or the periods they were put together in, with the sessions' own numbers. */
export function chartColumns(columns: readonly Column[], { unit, groups }: SessionGroups): readonly Column[] {
  if (unit === "session") return columns;
  return periodColumns(columns, "words", groups).map((column, i) => {
    const numbers = groups[i]!.sessions.map((s) => Number(columns[s]!.number) - 1);
    return { ...column, number: numbersOf({ ...groups[i]!, sessions: numbers }) };
  });
}

/** Under every column, what it did in every chapter. A paragraph belongs to the chapter `rowOf` gives it, wherever it stood then. */
export function gridRows({ changes, spans, kinds, histories }: MadeInput, rows: readonly ChapterRow[], rowOf: ReadonlyMap<string, string>, groups: readonly SessionGroup[]): readonly GridRow[] {
  const own = new Map<string, Map<string, Histories extends ReadonlyMap<string, infer H> ? H : never>>();
  for (const [id, history] of histories) {
    const row = rowOf.get(id) ?? GONE;
    own.set(row, (own.get(row) ?? new Map()).set(id, history));
  }
  const cells = rows.map((row) => {
    const sums = bySession(own.get(row.value) ?? new Map(), changes, spans, kinds);
    return groups.map((group) => {
      const inside = group.sessions.map((i) => spans[i]!), steps = row.steps.filter((step) => inside.some((s) => step >= s.first && step <= s.last));
      if (steps.length === 0) return null;
      const sum = none();
      for (const i of group.sessions) add(sum, sums[i]!);
      return { parts: partsOf(sum), removed: sum.removed, first: steps[0]!, changes: steps.length };
    });
  });
  const size = (cell: Omit<Cell, "width">) => cell.parts.reduce((n, p) => n + p.words, cell.removed);
  const top = topOf(cells.flatMap((row) => row.flatMap((cell) => (cell === null ? [] : [size(cell)]))));
  return rows.map((chapter, i) => ({ chapter, cells: cells[i]!.map((cell) => (cell === null ? null : { ...cell, width: Math.min(100, (size(cell) / top) * 100) })) }));
}
