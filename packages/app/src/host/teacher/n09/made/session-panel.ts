// What the panel of one session shows, read from the verified record: the places its replay stops at, the strip under the sheet
// and the sheet itself, with everything the session did up to a place. Pure, without React.
import { nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";

import type { Highlight } from "../../../shared/work-paper/comparison";
import { mergeVersions, type MergedVersions } from "../../../shared/work-paper/merge-versions";
import { changesBetween } from "../compare-numbers";
import type { LookKind } from "../kinds";
import type { SessionSpan } from "../model";
import type { ChangeGroup } from "../panel-model";
import type { Histories } from "../video";

type Span = Pick<SessionSpan, "first" | "last">;
type Text = { readonly removed: string; readonly inserted: string };

/** Where the replay of a session stops: after each word typed and after every other change; the last one is the end of the session. */
export function stopsOf({ first, last }: Span, groups: readonly ChangeGroup[], texts: ReadonlyMap<number, Text>): readonly number[] {
  const ends = new Set(groups.filter((g) => g.last >= first && g.first <= last).map((g) => g.last));
  const stops: number[] = [];
  for (let index = first; index <= last; index++) {
    if (index === last || ends.has(index) || /\s$/u.test(texts.get(index)?.inserted ?? "")) stops.push(index);
  }
  return stops;
}

export type StripPart = { readonly kind: LookKind; readonly stops: number };

/** The stops in a row by kind, those of one kind side by side together. */
export function stripOf(stops: readonly number[], kinds: ReadonlyMap<number, LookKind>): readonly StripPart[] {
  const parts: { kind: LookKind; stops: number }[] = [];
  for (const stop of stops) {
    const kind = kinds.get(stop) ?? "format", last = parts.at(-1);
    if (last?.kind === kind) last.stops++;
    else parts.push({ kind, stops: 1 });
  }
  return parts;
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
