// The kinds of a change as the replay shows them everywhere: one colour, one icon and one word each, in the list, on the
// track, on the phone's row and on the paper. Presentation only: how the record is read and grouped stays in panel-model.
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { kindMessages } from "./messages.hr";
import type { PinKind } from "./panel-model";
import type { SessionSpan } from "./model";
import { pasted } from "./video";

export type LookKind = "type" | "replace" | "delete" | "paste" | "suggestion" | "studio" | "restore" | "paragraph" | "format";
/** The order of the filter, of the stacked bar and of the words in a session's summary. */
export const LOOK_KINDS: readonly LookKind[] = ["type", "replace", "delete", "paste", "suggestion", "studio", "restore", "paragraph", "format"];

type Text = { removed: string; inserted: string };

/** An accepted suggestion and a restored version are named first; text over text by a paste is still a paste, as on the paper. */
export function lookKindOf(change: Pick<ReplayPlayerChange, "source" | "studio" | "suggestion" | "restore">, text: Text | undefined): LookKind {
  if (change.suggestion !== undefined) return "suggestion";
  if (change.restore !== undefined) return "restore";
  if (change.studio) return "studio";
  const removed = text?.removed ?? "";
  const inserted = text?.inserted ?? "";
  if (inserted !== "") return pasted(change.source) ? "paste" : removed !== "" ? "replace" : "type";
  return removed !== "" ? "delete" : "format";
}

const NONE: ReadonlySet<number> = new Set();

/**
 * The kind of every change, by its number. A new empty paragraph (`paragraphs`) is a kind of its own: it is no formatting, and
 * it wrote nothing, so it is not counted with what was typed either.
 */
export function lookKinds(changes: readonly ReplayPlayerChange[], texts: ReadonlyMap<number, Text>, paragraphs: ReadonlySet<number> = NONE): ReadonlyMap<number, LookKind> {
  return new Map(changes.map((c) => {
    const kind = lookKindOf(c, texts.get(c.index));
    return [c.index, kind === "format" && paragraphs.has(c.index) ? "paragraph" : kind] as const;
  }));
}

/** The list's own grouping kind, for a caller that has no change to read the kind from. */
export const lookOfPin = (kind: PinKind): LookKind => kind;

/** The class that gives a kind its colour: the approved prototype's five, and ours for the kinds its sample does not have. */
const KIND_CLASS: Record<LookKind, string> = {
  type: "k-utip", replace: "k-izmj", delete: "k-bris", paste: "k-lijep", suggestion: "k-prij",
  studio: "k-stud", restore: "k-vrac", paragraph: "k-odl", format: "k-obl",
};
export const kindClass = (kind: LookKind): string => KIND_CLASS[kind];
export const kindTitle = (kind: LookKind): string => kindMessages.title[kind];
export const kindDone = (kind: LookKind): string => kindMessages.done[kind];
/** The word of the filter: what the changes of the kind did, written as a name. */
export const kindFilter = (kind: LookKind): string => kindDone(kind).replace(/^./, (first) => first.toUpperCase());

export type KindRun = { first: number; last: number; kind: LookKind };

/** Neighbouring changes of one kind as one run, so a record of thousands of keys is a few shapes on the track. */
export function kindRuns(kinds: ReadonlyMap<number, LookKind>): KindRun[] {
  const runs: KindRun[] = [];
  for (const [index, kind] of kinds) {
    const before = runs[runs.length - 1];
    if (before !== undefined && before.kind === kind && before.last === index - 1) before.last = index;
    else runs.push({ first: index, last: index, kind });
  }
  return runs;
}

export type KindCount = { kind: LookKind; count: number };

/** How many changes of each kind there are, within one session or in the whole record; kinds with none are left out. */
export function kindCounts(kinds: ReadonlyMap<number, LookKind>, span?: Pick<SessionSpan, "first" | "last">): KindCount[] {
  const counts = new Map<LookKind, number>();
  for (const [index, kind] of kinds) {
    if (span !== undefined && (index < span.first || index > span.last)) continue;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return LOOK_KINDS.flatMap((kind) => (counts.has(kind) ? [{ kind, count: counts.get(kind)! }] : []));
}
