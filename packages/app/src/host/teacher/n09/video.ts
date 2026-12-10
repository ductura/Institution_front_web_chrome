/**
 * ED-REPRODUKCIJA-VIDEO: the replay played like a video. Pure decisions only, so they are tested on their own: which changes
 * are marks on the track (a paste or a drop, a larger deletion) and how far one tick of playback moves. Nothing here judges and
 * nothing speaks of time: a mark is named by its change and its characters, as the record logs them.
 */
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import { characters } from "@/components/replay/replay-view";

export type Histories = ReadonlyMap<string, readonly ParagraphHistoryEntry[]>;

/** A deletion of at least this many characters at once is a mark of its own. */
export const DELETE_MARK_CHARS = 20;

/** Text the record logs as put in from outside the keyboard: its source is not observed. */
export const pasted = (source: EvidenceSourceV2): boolean => source === "paste" || source === "drop";

export type VideoMark = { index: number; kind: "paste" | "delete"; chars: number; source: EvidenceSourceV2; blockIds: string[] };

/** The marks of the record in change order: every paste or drop, and every other change that removed many characters at once. */
export function marksOf(histories: Histories): VideoMark[] {
  const byIndex = new Map<number, { source: EvidenceSourceV2; inserted: number; removed: number; blockIds: string[] }>();
  for (const [id, history] of histories) {
    for (const e of history) {
      if (e.entry !== "change") continue;
      const at = byIndex.get(e.index) ?? { source: e.source, inserted: 0, removed: 0, blockIds: [] };
      at.inserted += characters(e.inserted);
      at.removed += characters(e.removed);
      at.blockIds.push(id);
      byIndex.set(e.index, at);
    }
  }
  const marks: VideoMark[] = [];
  for (const [index, c] of [...byIndex].sort((a, b) => a[0] - b[0])) {
    if (pasted(c.source) && c.inserted > 0) marks.push({ index, kind: "paste", chars: c.inserted, source: c.source, blockIds: c.blockIds });
    else if (c.removed >= DELETE_MARK_CHARS && c.removed > c.inserted) marks.push({ index, kind: "delete", chars: c.removed, source: c.source, blockIds: c.blockIds });
  }
  return marks;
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

/** A mark's size in pixels: 12 for a few characters, growing with the characters that came in at once, 28 at most. */
export const markSize = (chars: number): number => Math.round(Math.min(28, 12 + 3 * Math.log2(Math.max(1, chars / 20))));
