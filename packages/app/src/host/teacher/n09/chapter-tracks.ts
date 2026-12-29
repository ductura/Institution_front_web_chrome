// The chapters of the finished work over the changes of the record (R-7, R-44, R-116). Pure: it says which changes touched a
// chapter, in which sessions, and how much of the text written in it still stands. It counts; it compares no one and grades nothing.
import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";

import type { LookKind } from "./kinds";
import type { SessionSpan } from "./model";
import { sessionAt } from "./model";
import { chaptersOf } from "./portions";
import type { TextLineage } from "./text-lineage";
import type { Histories } from "./video";

/** Text before the first heading, and text of chapters the finished work no longer has, are rows of their own. */
export type ChapterRowKind = "chapter" | "before" | "gone";
/** Neighbouring changes of one kind. Places are changes, never time. */
export type Stretch = { readonly kind: LookKind; readonly first: number; readonly last: number };
export type ChapterRow = {
  readonly kind: ChapterRowKind;
  readonly value: string;
  readonly label: string | null;
  /** The heading in the finished work. */
  readonly heading: string | null;
  readonly steps: readonly number[];
  readonly sessions: readonly number[];
  readonly stretches: readonly Stretch[];
  /** The share of the text written here that stands at the end, 0 to 1; null when the record saw no text written here. */
  readonly kept: number | null;
  /** The nearest chapter that stands before this one in the work and was begun after it. */
  readonly begunBefore: string | null;
};

type Chapter = ReturnType<typeof chaptersOf>[number];

/** The chapters of the highest level. The one heading above everything (the title of the work) is no chapter. */
export function mainChapters(all: readonly Chapter[]): readonly Chapter[] {
  const within = (chapters: readonly Chapter[]): Chapter[] => {
    const held = new Set<string>();
    return chapters.filter((c) => {
      const inner = held.has(c.value.slice(2));
      if (!inner) for (const id of c.ids) held.add(id);
      return !inner;
    });
  };
  let main = within(all);
  while (main.length === 1) {
    const inner = within(all.slice(all.indexOf(main[0]!) + 1));
    if (inner.length < 2) break;
    main = inner;
  }
  return main;
}

const BEFORE = "b:";
export const GONE = "g:";

// A replacement can insert headings before removing the empty starting paragraph.
// The transient heading above it is not evidence that a chapter was deleted.
function removesStarter({ changes, histories, blocksBefore, blocksAt }: ChapterInput) {
  const [put, drop] = changes;
  if (put?.index !== 1 || put.kind !== "insert" || put.blockIds.length || put.segment !== 0 || put.sequence !== 1 ||
      drop?.index !== 2 || drop.kind !== "delete" || drop.blockIds.length !== 1 ||
      drop.segment !== put.segment || drop.sequence !== put.sequence) return false;
  const removal = histories.get(drop.blockIds[0]!)?.find(entry => entry.entry === "change" && entry.index === 2);
  if (removal?.entry !== "change" || removal.kind !== "delete" || removal.before !== "" || removal.after !== null) return false;
  const initial = blocksBefore(1);
  if (initial?.length !== 1 || initial[0]!.id !== drop.blockIds[0]) return false;
  const empty = (node: DocumentNodeV3) => {
    const block = replayRichBlock(node) ?? node;
    return block.type === "paragraph" && block.children.length === 0;
  };
  if (!empty(initial[0]!)) return false;
  const prior = blocksBefore(2), next = blocksAt(2);
  if (!prior || !next || !next.length || prior.length !== next.length + 1) return false;
  const last = prior.at(-1)!;
  return last.id === drop.blockIds[0] && empty(last) && next.every(node => node.id !== last.id);
}

/**
 * The paragraphs a change is about. A new or deleted paragraph is recorded together with its neighbour, or after a step that puts
 * nothing into it: that neighbour may stand in another chapter, where nothing was done.
 */
function aboutOf(input: ChapterInput): ReadonlyMap<number, readonly string[]> {
  const { changes, histories, blocksBefore, blocksAt } = input;
  const altered = new Map<number, string[]>(), silent = new Map<number, string[]>();
  for (const [id, history] of histories) for (const entry of history) {
    if (entry.entry !== "change") continue;
    const into = entry.before !== entry.after ? altered : entry.kind === "insert" || entry.kind === "delete" ? silent : null;
    if (into === null) continue;
    const own = into.get(entry.index);
    if (own === undefined) into.set(entry.index, [id]); else own.push(id);
  }
  const same = (index: number, ids: readonly string[]) => {
    const [was, now] = [blocksBefore(index), blocksAt(index)].map((blocks) => JSON.stringify(ids.map((id) => blocks?.find((node) => node.id === id) ?? null)));
    return was === now;
  };
  const starter = removesStarter(input);
  return new Map(changes.map(({ index, blockIds }) => {
    if (starter && index === 2) return [index, []];
    const put = altered.get(index);
    if (put !== undefined) return [index, put];
    // An insertion that added no text may still have put in a picture or a mark, so the paragraph itself is compared.
    return [index, silent.get(index)?.length === blockIds.length && same(index, blockIds) ? [] : blockIds];
  }));
}

export type ChapterInput = {
  readonly nodes: readonly DocumentNodeV3[];
  readonly changes: readonly {
    index: number; blockIds: readonly string[]; kind?: string; segment?: number; sequence?: number;
  }[];
  readonly kinds: ReadonlyMap<number, LookKind>;
  readonly spans: readonly SessionSpan[];
  readonly histories: Histories;
  /** Left out while no one asks how much of the text stands: it follows the text of the whole record. */
  readonly lineage?: TextLineage;
  /** The blocks of the work as it stood before a change; read only where the histories do not say enough. */
  readonly blocksBefore: (index: number) => readonly DocumentNodeV3[] | null;
  /** The same after the change. */
  readonly blocksAt: (index: number) => readonly DocumentNodeV3[] | null;
};

/** The row every paragraph of the record belongs to, by the paragraph's id; one that is not in the map belongs to `GONE`. */
export function chapterHomes({ nodes, changes, blocksBefore }: Pick<ChapterInput, "nodes" | "changes" | "blocksBefore">,
  chapters = mainChapters(chaptersOf(nodes)), onLost?: (ids: readonly string[], previous: readonly Chapter[]) => void,
): { readonly chapters: readonly Chapter[]; readonly rowOf: ReadonlyMap<string, string> } {
  const rowOf = new Map<string, string>(nodes.map((node) => [node.id, BEFORE]));
  const current = new Set(chapters.map(c => c.value));
  for (const chapter of chapters) for (const id of chapter.ids) rowOf.set(id, chapter.value);

  // A deleted paragraph belongs to the chapter it stood in when it was last there.
  const last = new Map<string, number>();
  for (const change of changes) for (const id of change.blockIds) if (!rowOf.has(id)) last.set(id, change.index);
  const lost = new Map<number, string[]>();
  for (const [id, index] of last) lost.set(index, [...(lost.get(index) ?? []), id]);
  for (const [index, ids] of lost) {
    const blocks = blocksBefore(index) ?? [];
    const previous = chaptersOf(blocks);
    onLost?.(ids, previous);
    // Adding or removing a second chapter can turn the title into a grid row or back.
    // Prefer the nearest heading that was a chapter then or is one now, even when it is gone.
    const old = new Set(mainChapters(previous));
    const candidates = previous.filter(c => current.has(c.value) || old.has(c)).reverse();
    const known = new Set<string>(blocks.map((node) => node.id));
    for (const id of ids) {
      const home = candidates.find(c => c.ids.has(id));
      // The heading that is still in the work says the chapter; one that is not, says the chapter is gone.
      const row = home === undefined ? (known.has(id) ? BEFORE : GONE) : rowOf.get(home.value.slice(2));
      rowOf.set(id, row ?? GONE);
    }
  }

  return { chapters, rowOf };
}

function stepsByChapter(input: ChapterInput, rowOf: ReadonlyMap<string, string>, extra?: ReadonlyMap<string, readonly string[]>) {
  const about = aboutOf(input);
  const steps = new Map<string, number[]>();
  for (const change of input.changes) {
    const rows = new Set<string>();
    for (const id of about.get(change.index)!) {
      rows.add(rowOf.get(id) ?? GONE);
      for (const value of extra?.get(id) ?? []) rows.add(value);
    }
    for (const row of rows) {
      const own = steps.get(row);
      if (own === undefined) steps.set(row, [change.index]); else own.push(change.index);
    }
  }
  return steps;
}

/** A paragraph belongs to one grid row but may also be under a title and several subheadings.
 * Match a deleted paragraph to those headings by id in its last verified state, never by label. */
function menuSteps(input: ChapterInput, chapters: readonly Chapter[]) {
  const main = mainChapters(chapters);
  const grid = new Set(main.map(c => c.value));
  const extra = new Map<string, string[]>();
  const add = (id: string, value: string) => {
    const scopes = extra.get(id);
    if (scopes) scopes.push(value); else extra.set(id, [value]);
  };
  const outside = new Set<string>();
  for (const chapter of chapters) if (!grid.has(chapter.value)) {
    outside.add(chapter.value);
    for (const id of chapter.ids) add(id, chapter.value);
  }
  const homes = chapterHomes(input, main, (ids, previous) => {
    if (outside.size === 0) return;
    const lost = new Set(ids);
    for (const chapter of previous) if (outside.has(chapter.value)) {
      for (const id of chapter.ids) if (lost.has(id)) add(id, chapter.value);
    }
  });
  return stepsByChapter(input, homes.rowOf, extra);
}

/** Resolve the menu on demand, reading the history of deleted paragraphs once across all selections. */
export function chapterPlayback(input: ChapterInput, chapters: readonly Chapter[]) {
  let steps: ReadonlyMap<string, number[]> | undefined;
  return (chapter: Chapter) => {
    steps ??= menuSteps(input, chapters);
    return steps.get(chapter.value) ?? [];
  };
}

export function chapterRows(input: ChapterInput, homes = chapterHomes(input)): readonly ChapterRow[] {
  const { kinds, spans, lineage } = input, { chapters, rowOf } = homes;
  if (chapters.length === 0) return [];
  const steps = stepsByChapter(input, rowOf);

  // Text is counted where it stands now, so moving it to another chapter loses none; what is gone is counted where it was written.
  const standing = new Map<string, number>();
  const add = <K,>(map: Map<K, number>, key: K, n: number) => map.set(key, (map.get(key) ?? 0) + n);
  for (const [id, writers] of lineage?.writers ?? []) for (const writer of writers) {
    if (writer === 0) continue;
    add(standing, rowOf.get(id) ?? GONE, 1);
  }
  const gone = new Map<string, number>();
  for (const [id, n] of lineage?.missing ?? []) add(gone, rowOf.get(id) ?? GONE, n);

  const order: { kind: ChapterRowKind; value: string; label: string | null }[] = [
    { kind: "before", value: BEFORE, label: null },
    ...chapters.map((c) => ({ kind: "chapter" as const, value: c.value, label: c.label })),
    { kind: "gone", value: GONE, label: null },
  ];
  const begun = (value: string) => steps.get(value)?.[0] ?? Infinity;
  return order.flatMap(({ kind, value, label }, place): ChapterRow[] => {
    const own = steps.get(value) ?? [];
    // A chapter with no change stays, so no heading of the work is missing; the other two rows are only there when they hold something.
    if (own.length === 0 && kind !== "chapter") return [];
    const stands = standing.get(value) ?? 0, total = stands + (gone.get(value) ?? 0);
    const later = kind !== "chapter" ? undefined
      : chapters.slice(0, place - 1).findLast((c) => begun(c.value) !== Infinity && begun(value) < begun(c.value));
    return [{
      kind, value, label, heading: kind === "chapter" ? value.slice(2) : null, steps: own,
      sessions: [...new Set(own.flatMap((step) => sessionAt(spans, step)?.number ?? []))],
      stretches: stretchesOf(own, kinds, spans), kept: lineage?.missing == null || total === 0 ? null : stands / total, begunBefore: later?.label ?? null,
    }];
  });
}

/** A stretch ends where the kind, the session or the row of numbers does. */
function stretchesOf(steps: readonly number[], kinds: ReadonlyMap<number, LookKind>, spans: readonly SessionSpan[]): Stretch[] {
  const out: { kind: LookKind; first: number; last: number }[] = [];
  for (const step of steps) {
    const kind = kinds.get(step) ?? "format";
    const open = out.at(-1);
    if (open?.kind === kind && open.last === step - 1 && sessionAt(spans, open.last) === sessionAt(spans, step)) open.last = step;
    else out.push({ kind, first: step, last: step });
  }
  return out;
}
