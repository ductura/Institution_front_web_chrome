/**
 * ED-REPRODUKCIJA-VIDEO: the replay played like a video. Pure decisions only, so they are tested on their own: which changes
 * are marks on the track (a paste or a drop, a larger deletion) and how far one tick of playback moves. Nothing here judges and
 * nothing speaks of time: a mark is named by its change and its characters, as the record logs them.
 */
import { editText } from "@/client/replay-record/replay-footnotes";
import type { ParagraphHistoryEntry, ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReplayAnnotation } from "@/client/replay-record/replay-timeline";
import type { EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import { characters } from "@/components/replay/replay-view";

export type Histories = ReadonlyMap<string, readonly ParagraphHistoryEntry[]>;

/** A deletion of at least this many characters at once is a mark of its own. */
export const DELETE_MARK_CHARS = 20;

/**
 * The changes that are a large paste: more characters at once than the faculty's threshold, which the process summary
 * gives (`pastes.listedAboveCharacters`, PRODUCT §5 rule 12), so the replay and the summary draw the same line. With no
 * threshold read (null) no paste is large. Only a change the record logs as a paste counts, as in the summary: a drop can
 * be a move of the writer's own text, so a drop is never large, whatever its size.
 */
export const bigPastes = (marks: readonly VideoMark[], above: number | null): Set<number> =>
  new Set(above === null ? [] : marks.filter((mark) => mark.kind === "paste" && mark.source === "paste" && mark.chars > above).map((mark) => mark.index));

/** Whether a pasted piece is a large paste, by the record's marks. A pasted piece is one change (`sessionPieces`). */
export const bigPiece = (ends: readonly (readonly [number, number])[], big: ReadonlySet<number>): boolean => ends.some(([index]) => big.has(index));

/** Text the record logs as put in from outside the keyboard: its source is not observed. */
export const pasted = (source: EvidenceSourceV2): boolean => source === "paste" || source === "drop";

export type VideoMark = { index: number; kind: "paste" | "delete"; chars: number; source: EvidenceSourceV2; blockIds: string[] };

type Change = ReplayAnnotation & { source: EvidenceSourceV2; inserted: number; removed: number; blockIds: string[] };

/** What each change did, summed over the paragraphs it touched and their footnotes, in change order. */
function changesOf(histories: Histories): [number, Change][] {
  const byIndex = new Map<number, Change>();

  for (const [id, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      const at = byIndex.get(e.index) ?? { source: e.source, inserted: 0, removed: 0, blockIds: [],
        ...(e.studio && { studio: e.studio }),
        ...(e.restore === undefined ? {} : { restore: e.restore }), ...(e.suggestion === undefined ? {} : { suggestion: e.suggestion }) };
      const { inserted, removed } = editText(e);
      at.inserted += characters(inserted);
      at.removed += characters(removed);
      at.blockIds.push(id);
      byIndex.set(e.index, at);
    }
  }
  return [...byIndex].sort((a, b) => a[0] - b[0]);
}

/** The marks of the record in change order: every paste or drop, and every other change that removed many characters at once. */
export function marksOf(histories: Histories): VideoMark[] {
  const marks: VideoMark[] = [];
  for (const [index, c] of changesOf(histories)) {
    if (pasted(c.source) && c.inserted > 0) marks.push({ index, kind: "paste", chars: c.inserted, source: c.source, blockIds: c.blockIds });
    else if (c.removed >= DELETE_MARK_CHARS && c.removed > c.inserted) marks.push({ index, kind: "delete", chars: c.removed, source: c.source, blockIds: c.blockIds });
  }
  return marks;
}

/** A replacement shorter than this (the larger side, in characters) is a correction of typing, not a mark of its own. */
export const REPLACE_MARK_CHARS = 3;

export type RailMarkKind = "studio" | "paste" | "delete" | "replace" | "restore" | "suggestion";
export type RailMark = ReplayAnnotation & { index: number; kind: RailMarkKind; chars: number; source: EvidenceSourceV2 };
type AnnotatedChange = Pick<ReplayPlayerChange, "index" | "source" | "studio" | "restore" | "suggestion">;

/** Overlapping annotations remain reachable from either legend, including when the same step pasted or removed text. */
export const hasRailKind = (mark: RailMark, kind: RailMarkKind): boolean =>
  mark.kind === kind || (kind === "restore" && mark.restore !== undefined) || (kind === "suggestion" && mark.suggestion !== undefined);

/**
 * The marks of the rail (REP-2): the marks of `marksOf`, as they are, and a third kind, the replacement: a change that took
 * text out and put text in at once, typed (a pasted insert stays a paste, a large removal stays a deletion). Every
 * annotated change is reachable too, even a formatting-only step or a document change with no paragraph history.
 */
export function railMarksOf(histories: Histories, changes: readonly AnnotatedChange[] = []): RailMark[] {
  const own = new Map(marksOf(histories).map((mark) => [mark.index, mark] as const));
  const all = new Map(changesOf(histories));
  for (const change of changes) {
    if (!change.studio && change.restore === undefined && change.suggestion === undefined) continue;
    const found = all.get(change.index) ?? { source: change.source, inserted: 0, removed: 0, blockIds: [] };
    all.set(change.index, { ...found, ...(change.studio && { studio: change.studio }), ...(change.restore === undefined ? {} : { restore: change.restore }),
      ...(change.suggestion === undefined ? {} : { suggestion: change.suggestion }) });
  }
  const marks: RailMark[] = [];
  for (const [index, c] of [...all].sort((a, b) => a[0] - b[0])) {
    const mark = own.get(index);
    const annotation = { ...(c.restore === undefined ? {} : { restore: c.restore }), ...(c.suggestion === undefined ? {} : { suggestion: c.suggestion }) };
    if (c.studio === "continuation") continue;
    if (c.studio) marks.push({ index, kind: "studio", studio: c.studio, source: c.source, chars: c.inserted });
    else if (mark !== undefined) marks.push({ index, kind: mark.kind, chars: mark.chars, source: mark.source, ...annotation });
    else if (!pasted(c.source) && c.removed > 0 && c.inserted > 0 && Math.max(c.removed, c.inserted) >= REPLACE_MARK_CHARS)
      marks.push({ index, kind: "replace", chars: Math.max(c.removed, c.inserted), source: c.source, ...annotation });
    else if (c.restore !== undefined || c.suggestion !== undefined)
      marks.push({ index, kind: c.restore !== undefined ? "restore" : "suggestion", chars: Math.max(c.removed, c.inserted), source: c.source, ...annotation });
  }
  return marks;
}

/** The text one change took out and put in, over every paragraph it touched, cut to `max` characters each. */
export function excerptOf(histories: Histories, index: number, max = 160): { removed: string; inserted: string } {
  let removed = "";
  let inserted = "";
  for (const history of histories.values()) {
    for (const e of history) {
      if (e.entry !== "change" || e.index !== index) continue;
      const text = editText(e, " ");
      removed += text.removed;
      inserted += text.inserted;
    }
  }
  const cut = (s: string): string => { const one = s.replace(/\s+/g, " "); return one.length > max ? `${one.slice(0, max)}…` : one; };
  return { removed: cut(removed), inserted: cut(inserted) };
}

export type PackPoint = { at: number; index: number };
export type Pack<T extends PackPoint = PackPoint> = { entries: T[]; x: number; left: number; right: number };

/**
 * Close marks grouped into one pack by the width there is: points (`at` 0 to 1 along the track) whose centres are less than
 * `size` px from the pack before are in it. Every point is in exactly one pack, so every mark stays reachable.
 */
export function packMarks<T extends PackPoint>(points: readonly T[], width: number, size: number): Pack<T>[] {
  const packs: Pack<T>[] = [];
  for (const point of [...points].sort((a, b) => a.at - b.at || a.index - b.index)) {
    const x = point.at * width;
    const tail = packs[packs.length - 1];
    if (tail !== undefined && x - tail.right < size) { tail.entries.push(point); tail.right = x; tail.x = (tail.left + x) / 2; }
    else packs.push({ entries: [point], x, left: x, right: x });
  }
  return packs;
}

/** The histories of every paragraph the record touched, read once. */
export function historiesOf(
  changes: readonly { blockIds: readonly string[] }[], history: (id: string) => readonly ParagraphHistoryEntry[],
): Map<string, readonly ParagraphHistoryEntry[]> {
  const ids = [...new Set(changes.flatMap((c) => c.blockIds))];
  return new Map(ids.map((id) => [id, history(id)]));
}

/**
 * Where one tick of playback lands: `count` steps on from place `place` among `steps`, never past the end and, when pausing
 * at marks, never past the next mark, so fast playback still stops on every paste.
 */
/**
 * Where playback starts from: the place of the last step at or before change `n`, or -1 when `n` is before the first step
 * (as after jumping to a session's first change), so the first tick lands on the first step and skips none.
 */
export const playFrom = (steps: readonly number[], n: number): number => steps.reduce((at, s, i) => (s <= n ? i : at), -1);

export function advance(steps: readonly number[], place: number, count: number, stopAt: ReadonlySet<number> | null): number {
  const last = steps.length - 1;
  let to = place;
  for (let k = 0; k < Math.max(1, count) && to < last; k++) {
    to++;
    if (stopAt !== null && stopAt.has(steps[to]!)) break;
  }
  return to;
}

/** A mark's place on the track, in percent of its width (steps are places 0 to length - 1). */
export const markPercent = (steps: readonly number[], index: number): number | null => {
  const at = steps.indexOf(index);
  if (at < 0) return null;
  return steps.length <= 1 ? 0 : (at / (steps.length - 1)) * 100;
};

/**
 * One piece of a session's words (Daniel 10. 12.: only words). `text` is what came in from the keyboard, `paste` what the
 * record logs as pasted or dropped, `delete` what was taken out, `gap` a gap in the record before change `first`. A piece spans
 * changes `first` to `last`; `apart` says it is in another paragraph than the piece before it. Nothing says who wrote it.
 */
export type SessionPiece =
  | { kind: "studio" | "text" | "paste" | "delete"; text: string; first: number; last: number; apart: boolean; ends: [index: number, end: number][] }
  | { kind: "gap"; gap: ReplayGap; first: number; last: number; apart: boolean };

/**
 * A piece cut where the replay is (Daniel 10. 12.: read along like karaoke): `done` the words of the changes before change `n`,
 * `now` the words of change `n` itself, `ahead` the rest. A piece the replay has passed is all `done`, one it has not reached
 * all `ahead`.
 */
export function cutAt(piece: Extract<SessionPiece, { ends: unknown }>, n: number): { done: string; now: string; ahead: string } {
  let from = 0;
  let to = 0;
  for (const [index, end] of piece.ends) {
    if (index < n) { from = end; to = end; } else if (index === n) to = end;
  }
  return { done: piece.text.slice(0, from), now: piece.text.slice(from, to), ahead: piece.text.slice(to) };
}

/**
 * The words of one session, changes `first` to `last` in change order: for each change what it took out and then what it put
 * in, white space made single, and the record's gaps where they fall. Neighbouring typed pieces, and neighbouring deleted
 * ones, in one paragraph are joined, so typing reads as words and not as one letter a piece; each paste stays its own piece. No time of any kind: only the order of the changes (D-239).
 */
export function sessionPieces(
  histories: Histories, gaps: readonly { gap: ReplayGap; beforeIndex: number }[], first: number, last: number,
): SessionPiece[] {
  const parts: { index: number; order: number; block: string; kind: "studio" | "text" | "paste" | "delete"; text: string }[] = [];
  for (const [id, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change" || e.index < first || e.index > last) continue;
      const text = editText(e, " ");
      const removed = text.removed.replace(/\s+/g, " ");
      const inserted = text.inserted.replace(/\s+/g, " ");
      // Words of two cells of a table never join, as those of two paragraphs do not.
      const block = e.cells ? `${id} ${e.cells.length === 1 ? e.cells[0]!.place : e.index}` : id;
      if (removed.trim() !== "") parts.push({ index: e.index, order: 0, block, kind: "delete", text: removed });
      if (inserted !== "") parts.push({ index: e.index, order: 1, block, kind: e.studio ? "studio" : pasted(e.source) ? "paste" : "text", text: inserted });
    }
  }
  parts.sort((a, b) => a.index - b.index || a.order - b.order);
  const pieces: SessionPiece[] = [];
  let block: string | null = null;
  let g = 0;
  const inRange = gaps.filter((x) => x.beforeIndex >= first && x.beforeIndex <= last).sort((a, b) => a.beforeIndex - b.beforeIndex);
  for (const p of parts) {
    while (g < inRange.length && inRange[g]!.beforeIndex <= p.index) {
      pieces.push({ kind: "gap", gap: inRange[g]!.gap, first: inRange[g]!.beforeIndex, last: inRange[g]!.beforeIndex, apart: false });
      g++;
    }
    const apart = block !== null && block !== p.block;
    const before = pieces[pieces.length - 1];
    // A paste is never joined to its neighbour: each piece is one logged paste, so a mark on it speaks of that change alone.
    if (before !== undefined && before.kind === p.kind && p.kind !== "paste" && p.kind !== "studio" && !apart) {
      // One space where two would meet, so the ends stay true to the text.
      before.text += before.text.endsWith(" ") && p.text.startsWith(" ") ? p.text.slice(1) : p.text;
      before.last = p.index;
      before.ends.push([p.index, before.text.length]);
    } else {
      pieces.push({ kind: p.kind, text: p.text, first: p.index, last: p.index, apart, ends: [[p.index, p.text.length]] });
    }
    block = p.block;
  }
  for (; g < inRange.length; g++) pieces.push({ kind: "gap", gap: inRange[g]!.gap, first: inRange[g]!.beforeIndex, last: inRange[g]!.beforeIndex, apart: false });
  return pieces;
}

/** How far the replay is through a session, from 0 before its first change to 1 at its last. */
export const sessionShare = (first: number, last: number, n: number): number =>
  Math.min(1, Math.max(0, (n - first + 1) / Math.max(1, last - first + 1)));
