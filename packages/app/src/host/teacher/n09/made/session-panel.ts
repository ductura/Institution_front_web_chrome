// What the panel of one session shows, read from the verified record: the places its replay stops at, the strip under the sheet
// and the sheet itself, with everything the session did up to a place. Pure, without React.
import { combinedEvidence, type Evidence, type LevelledChange } from "../evidence";
import { nodeText } from "@/components/replay/replay-view";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";

import type { Highlight } from "../../../shared/work-paper/comparison";
import { mergeVersions, type MergedVersions } from "../../../shared/work-paper/merge-versions";
import { changesBetween } from "../compare-numbers";
import type { LookKind } from "../kinds";
import type { SessionSpan } from "../model";
import type { ChangeGroup, WordRows } from "../panel-model";
import type { Histories } from "../video";

type Span = Pick<SessionSpan, "first" | "last">;
type Text = { readonly removed: string; readonly inserted: string };

/** A row may combine changes. Only name evidence shared by every change it shows. */
export function rowEvidence(changes: readonly Pick<ReplayPlayerChange, "index" | "evidenceKind">[], { first, last }: Span) {
  const kind = changes[first - 1]?.evidenceKind;
  if (!kind) return null;
  for (let index = first; index <= last; index++) {
    const change = changes[index - 1];
    if (change?.index !== index || change.evidenceKind !== kind) return null;
  }
  return kind;
}

/** The evidence of the changes a row shows, or null when it shows none. A level is "not recorded" only when none of them has one. */
export function rowLevels(changes: readonly LevelledChange[], { first, last }: Span): Evidence | null {
  const shown = changes.slice(first - 1, last);
  return shown.length > 0 ? combinedEvidence(shown) : null;
}

/** Where the replay of a session stops: after each word typed and after every other change; the last one is the end of the session. */
export function stopsOf({ first, last }: Span, groups: readonly ChangeGroup[], texts: ReadonlyMap<number, Text>): readonly number[] {
  const ends = new Set(groups.filter((g) => g.last >= first && g.first <= last).map((g) => g.last));
  const stops: number[] = [];
  for (let index = first; index <= last; index++) {
    if (index === last || ends.has(index) || /\s$/u.test(texts.get(index)?.inserted ?? "")) stops.push(index);
  }
  return stops;
}

/** Count newly completed words at each stop, including every word from a single paste. */
export function wordStops(stops: readonly number[], words: WordRows): readonly (number | null)[] {
  const ends = words.rows.flat().sort((a, b) => a.last - b.last);
  let at = 0;
  let count = 0;
  return stops.map((stop) => {
    const before = at;
    while (at < ends.length && ends[at]!.last <= stop) {
      if (!ends[at]!.again) count++;
      at++;
    }
    return at > before && count > 0 ? count : null;
  });
}

/** The current edit's blocks, or the nearest passage when the stop has no blocks of its own. */
export function passageAt(changes: readonly Pick<ReplayPlayerChange, "blockIds">[], { first, last }: Span, stop: number | null, group: ChangeGroup | null): ReadonlySet<string> {
  const own = stop === null ? [] : changes.slice((group?.first ?? stop) - 1, stop).flatMap((change) => change.blockIds);
  if (own.length > 0) return new Set(own);
  for (let index = (stop ?? first) - 1; index >= first; index--) {
    const ids = changes[index - 1]?.blockIds;
    if (ids?.length) return new Set(ids);
  }
  for (let index = first; index <= last; index++) {
    const ids = changes[index - 1]?.blockIds;
    if (ids?.length) return new Set(ids);
  }
  return new Set();
}

/** Give a paste its word width, while keeping non-text edits reachable by pointer and keyboard. */
export function stripOf(stops: readonly number[], kinds: ReadonlyMap<number, LookKind>, words: readonly (number | null)[]) {
  const parts: { kind: LookKind; width: number }[] = [];
  const ticks = [0];
  let counted = 0;
  stops.forEach((stop, i) => {
    const end = words[i] ?? counted;
    const width = Math.max(1, end - counted);
    counted = end;
    ticks.push(ticks[i]! + width);
    const kind = kinds.get(stop) ?? "format", last = parts.at(-1);
    if (last?.kind === kind) last.width += width;
    else parts.push({ kind, width });
  });
  return { parts, ticks, total: ticks[stops.length]! };
}

export function nearestStop(ticks: readonly number[], value: number) {
  let lo = 0, hi = ticks.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (value < (ticks[mid]! + ticks[mid + 1]!) / 2) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** The added words cut where the kind of the change behind them differs. `by` is the change of each character of the later text. */
export function toned(marks: readonly Highlight[], by: readonly number[], kinds: ReadonlyMap<number, LookKind>): Highlight[] {
  let removed = 0;
  return marks.flatMap((mark) => {
    if (mark.kind === "removed") { removed += mark.to - mark.from; return [mark]; }
    const out: Highlight[] = [];
    for (let i = mark.from; i < mark.to; i++) {
      const last = out.at(-1), change = by[i - removed];
      // A letter that stayed inside a rewritten word belongs to the piece it is in.
      const tone = change ? kinds.get(change) : last?.tone;
      if (last !== undefined && last.tone === tone) last.to = i + 1;
      else out.push({ from: i, to: i + 1, kind: "added", ...(tone === undefined ? {} : { tone }) });
    }
    return out;
  });
}

export type SessionSheet = MergedVersions & {
  /** The blocks the session did not touch; the sheet leaves them out and the rest keeps its numbers. */
  readonly omitted: ReadonlySet<string>;
};

/** The work after change `at` with what the session did to it since it began: only the parts it touched, each under its heading. */
export function sessionSheet(before: readonly DocumentNodeV3[], after: readonly DocumentNodeV3[], from: number, at: number, touched: ReadonlySet<string>, histories: Histories, kinds: ReadonlyMap<number, LookKind>): SessionSheet {
  const merged = mergeVersions(before, after);
  const was = new Map<string, string>(before.map((node) => [node.id, nodeText(node)]));
  const is = new Map<string, string>(after.map((node) => [node.id, nodeText(node)]));
  const marks = new Map([...merged.marks].map(([id, ranges]) => {
    const text = is.get(id);
    const by = text === undefined ? null : changesBetween(histories.get(id) ?? [], from, at, was.get(id) ?? "", text);
    return [id, by === null ? ranges : toned(ranges, by.insertedBy, kinds)] as const;
  }));
  const omitted = new Set<string>(merged.nodes.map((node) => node.id));
  let heading: string | null = null;
  for (const { id, type } of merged.nodes) {
    if (type === "heading") heading = id;
    if (!touched.has(id)) continue;
    omitted.delete(id);
    if (heading !== null) omitted.delete(heading);
  }
  return { ...merged, marks, omitted };
}
