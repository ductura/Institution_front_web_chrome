// Which change of the record brought each piece of the text that stands in the work after change `at` (R-54, R-43). Pure: it
// follows the verified text of every paragraph forward, one change after another. It says where text stands, never who thought of it.
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { Histories } from "./video";

type Change = Extract<ParagraphHistoryEntry, { entry: "change" }>;
/** The writers of a text, one for each UTF-16 unit; 0 is text the record did not see come in. */
// One shared origin per insertion, including when a single change writes to several chapters.
type Origin = 0 | { writer: number; block: string; restored?: number };
type Writers = Origin[];
const writerOf = (origin: Origin): number => typeof origin === "number" ? origin : origin.writer;
export const BEFORE_RECORD = 0;

export type Fate =
  /** Some of the text it wrote or restored still stands. */
  | "kept"
  /** It brought text, and none of it stands any more. */
  | "discarded"
  /** It brought no text: it deleted, moved, joined or formatted. */
  | "none";

export type TextLineage = {
  readonly at: number;
  /** For each paragraph with text: the change that brought each UTF-16 unit of it. */
  readonly writers: ReadonlyMap<string, readonly number[]>;
  /** The text `writers` speaks of. */
  readonly texts: ReadonlyMap<string, string>;
  /** For each change that brought new text: how many UTF-16 units it brought into each paragraph, also those that are gone by `at`. */
  readonly brought: ReadonlyMap<number, ReadonlyMap<string, number>>;
  /** Recorded units no longer present, by original paragraph, or null across a gap. */
  readonly missing: ReadonlyMap<string, number> | null;
  /** For every change up to `at` that touched a paragraph. */
  readonly fates: ReadonlyMap<number, Fate>;
};

const LOW = /[\uDC00-\uDFFF]/;
const splits = (text: string, at: number): boolean => at > 0 && at < text.length && LOW.test(text[at]!);

/** What differs between two texts, never half of one character. */
function differenceOf(before: string, after: string) {
  // Most changes append text. Compare the prefix in one pass without splitting a surrogate pair.
  if (after.startsWith(before) && !splits(after, before.length)) {
    return { start: before.length, removed: 0, inserted: after.length - before.length };
  }
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  if (splits(before, start) || splits(after, start)) start--;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  if (splits(before, before.length - end) || splits(after, after.length - end)) end--;
  return { start, removed: before.length - start - end, inserted: after.length - start - end };
}

type Edit = { id: string; entry: Change; after: string; start: number; gone: string; goneWriters: Writers; came: string };

/** Preserve the split/join trace, but withhold percentages if more than one
 * source fits, or if two destinations claim overlapping units of one source. */
function traceMove(edit: Edit, sources: readonly Edit[], own: Writers, used: Map<Edit, [number, number][]>): boolean {
  if (!edit.came) return true;
  let certain = true, matched = false;
  for (const from of sources) {
    if (from === edit) continue;
    const size = Math.min(from.gone.length, edit.came.length);
    const gone = from.gone.length - size, came = edit.came.length - size;
    const suffix = from.gone.slice(gone) === edit.came.slice(came);
    const prefix = from.gone.slice(0, size) === edit.came.slice(0, size);
    if (!prefix && !suffix) continue;
    if (matched) return false;
    const g = suffix ? gone : 0, c = suffix ? came : 0;
    const ranges = used.get(from) ?? [];
    if (ranges.some(([a, b]) => a < g + size && g < b)) {
      certain = false;
      continue;
    }
    if (prefix && suffix && (gone !== 0 || came !== 0)) certain = false;
    for (let i = 0; i < size; i++) own[c + i] = from.goneWriters[g + i]!;
    ranges.push([g, g + size]);
    used.set(from, ranges);
    matched = true;
  }
  return certain;
}

/** Undo, redo and the restore of a version bring back text the paragraph had; anything else that looks the same was written anew. */
const mayReturn = (entry: Change): boolean => entry.restore !== undefined || entry.source === "unattributed";

export function lineageOf(histories: Histories, at: number): TextLineage {
  const byIndex = new Map<number, { id: string; entry: Change }[]>();
  let continuous = true;
  const wanted = new Map<string, Set<string>>();
  for (const [id, history] of histories) for (const entry of history) {
    if (entry.entry === "gap") {
      if (entry.beforeIndex <= at + 1) continuous = false;
      continue;
    }
    if (entry.index > at) continue;
    const same = byIndex.get(entry.index);
    if (same === undefined) byIndex.set(entry.index, [{ id, entry }]); else same.push({ id, entry });
    if (mayReturn(entry) && entry.after) wanted.set(id, (wanted.get(id) ?? new Set()).add(entry.after));
  }
  const texts = new Map<string, { text: string; writers: Writers }>();
  const states = new Map<string, Map<string, Writers>>();
  const keep = (id: string, text: string, writers: Writers) => {
    if (!wanted.get(id)?.has(text)) return;
    const own = states.get(id) ?? new Map<string, Writers>();
    states.set(id, own.set(text, writers.slice()));
  };
  const brought = new Map<number, Map<string, number>>(), returned = new Set<number>();
  for (const index of [...byIndex.keys()].sort((a, b) => a - b)) {
    const edits = byIndex.get(index)!.map(({ id, entry }): Edit => {
      const before = entry.before ?? "", after = entry.after ?? "";
      let now = texts.get(id);
      if (now === undefined) texts.set(id, now = { text: "", writers: [] });
      if (now.text !== before) {
        // The paragraph changed inside a break of the record, or stood before it began: nobody is said to have written that.
        const { start, removed, inserted } = differenceOf(now.text, before);
        now.writers.splice(start, removed, ...new Array<Origin>(inserted).fill(BEFORE_RECORD));
        keep(id, before, now.writers);
      }
      const { start, removed, inserted } = differenceOf(before, after);
      return { id, entry, after, start, gone: before.slice(start, start + removed), goneWriters: now.writers.slice(start, start + removed), came: after.slice(start, start + inserted) };
    });
    // A move needs a second paragraph in this change, and text removed there.
    const sources = edits.length > 1 ? edits.filter(edit => edit.gone.length > 0) : [];
    const used = sources.length ? new Map<Edit, [number, number][]>() : null;
    for (const edit of edits) {
      const now = texts.get(edit.id)!;
      const earlier = edit.came !== "" && mayReturn(edit.entry) ? states.get(edit.id)?.get(edit.after) : undefined;
      if (earlier !== undefined) {
        // Only the reinserted units belong to this return. The rest keep their current history.
        const prior = now.writers, end = edit.start + edit.came.length;
        const restored = new Map<Origin, Origin>();
        now.writers = earlier.map((origin, i) => {
          if (i < edit.start) return prior[i]!;
          if (i >= end) return prior[i - edit.came.length + edit.gone.length]!;
          let copy = restored.get(origin);
          if (copy === undefined) {
            copy = { writer: writerOf(origin), block: origin === 0 ? edit.id : origin.block, restored: index };
            restored.set(origin, copy);
          }
          return copy;
        });
        returned.add(index);
      } else {
        const freshOrigin = { writer: index, block: edit.id };
        const own = new Array<Origin>(edit.came.length).fill(freshOrigin);
        let fresh = own.length;
        if (used && edit.came) {
          if (!traceMove(edit, sources, own, used)) continuous = false;
          fresh = own.reduce<number>((sum, writer) => sum + Number(writer === freshOrigin), 0);
        }
        if (fresh > 0) brought.set(index, (brought.get(index) ?? new Map<string, number>()).set(edit.id, fresh));
        now.writers.splice(edit.start, edit.gone.length, ...own);
      }
      now.text = edit.after;
      keep(edit.id, now.text, now.writers);
    }
  }
  const missing = new Map<string, number>();
  for (const blocks of brought.values()) for (const [id, n] of blocks) missing.set(id, (missing.get(id) ?? 0) + n);
  const writers = new Map<string, number[]>(), standing = new Set<number>();
  for (const [id, now] of texts) {
    if (now.text === "") continue;
    // Adjacent units from one insertion share an origin. Count the run once.
    const ids = new Array<number>(now.writers.length);
    for (let start = 0, end; start < now.writers.length; start = end) {
      const origin = now.writers[start]!;
      const writer = writerOf(origin);
      end = start;
      do { ids[end++] = writer; } while (end < now.writers.length && now.writers[end] === origin);
      standing.add(writer);
      if (origin !== 0) {
        if (origin.restored !== undefined) standing.add(origin.restored);
        if (writer !== BEFORE_RECORD) {
          const left = missing.get(origin.block) ?? 0;
          const count = end - start;
          if (left < count) continuous = false;
          else missing.set(origin.block, left - count);
        }
      }
    }
    writers.set(id, ids);
  }
  const fates = new Map([...byIndex.keys()].map((index): [number, Fate] =>
    [index, standing.has(index) ? "kept" : brought.has(index) || returned.has(index) ? "discarded" : "none"]));
  return { at, writers, missing: continuous ? missing : null, texts: new Map([...texts].map(([id, now]) => [id, now.text])), brought, fates };
}

/** The changes with one fate, in the order of the record. */
export const changesWith = (lineage: TextLineage, fate: Fate): readonly number[] =>
  [...lineage.fates].flatMap(([index, own]) => (own === fate ? [index] : [])).sort((a, b) => a - b);
