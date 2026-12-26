import type { JcsJsonValue } from "@/domain/forensics/jcs";

/**
 * The documents of a verified replay as plain data, so that a worker can hand them to the page (REPRO-BRZINA-WEB, PR B).
 *
 * A change touches a block or two, so each block is written once and a document is only what differs from the one before
 * it. `openDocuments` gives back the same documents and the same paragraph histories as the replay they were packed from.
 */
export type PackedDocuments = {
  readonly format: 1;
  /** The distinct blocks: the id of each, its plain text and its editor JSON as text, read only when it is shown. */
  readonly ids: readonly (string | null)[];
  readonly texts: readonly string[];
  readonly views: readonly string[];
  /** The distinct editor JSON around the blocks: the document's type and attributes. */
  readonly shells: readonly string[];
  /** Per document: its frame, then where it departs from the document before, how many blocks go, and the blocks that come. */
  readonly documents: readonly (readonly number[])[];
  /** Per change 0..N the document after it, and per change 1..N the one before it. */
  readonly after: readonly number[];
  readonly before: readonly number[];
  /** Per paragraph, in threes: the change, the paragraph's block before it and after it; -1 where there was none. */
  readonly history: readonly (readonly [string, readonly number[]])[];
};

/** What packing asks of a replayer: the blocks are immutable objects, the same object for the same content. */
export interface DocumentParts<TDocument> {
  blocks(document: TDocument): readonly object[];
  block(block: object): { id: string | null; text: string; view: JcsJsonValue };
  /** The object the frame depends on, and the frame. */
  frame(document: TDocument): { key: object; view: () => JcsJsonValue };
}

export type OpenDocuments = {
  documentAt(index: number): JcsJsonValue;
  documentBefore(index: number): JcsJsonValue;
  /** The changes of one paragraph and its text before and after each. */
  blockTexts(blockId: string): { index: number; before: string | null; after: string | null }[];
};

export function packDocuments<TDocument>(
  documents: readonly TDocument[], before: readonly TDocument[], byBlock: ReadonlyMap<string, readonly number[]>, parts: DocumentParts<TDocument>,
): PackedDocuments {
  const ids: (string | null)[] = [];
  const texts: string[] = [];
  const views: string[] = [];
  const shells: string[] = [];
  const packed: number[][] = [];
  const blockNumbers = new Map<object, number>();
  const shellNumbers = new Map<object, number>();
  const documentNumbers = new Map<TDocument, number>();
  const numberOf = (block: object): number => {
    let at = blockNumbers.get(block);
    if (at === undefined) {
      const { id, text, view } = parts.block(block);
      at = ids.push(id) - 1;
      texts.push(text);
      views.push(JSON.stringify(view));
      blockNumbers.set(block, at);
    }
    return at;
  };
  let last: readonly object[] = [];
  const add = (document: TDocument): number => {
    const known = documentNumbers.get(document);
    if (known !== undefined) return known;
    const blocks = parts.blocks(document);
    let start = 0;
    while (start < last.length && start < blocks.length && last[start] === blocks[start]) start++;
    let end = 0;
    while (end < last.length - start && end < blocks.length - start && last[last.length - 1 - end] === blocks[blocks.length - 1 - end]) end++;
    const { key, view } = parts.frame(document);
    let frame = shellNumbers.get(key);
    if (frame === undefined) shellNumbers.set(key, (frame = shells.push(JSON.stringify(view())) - 1));
    const at = packed.push([frame, start, last.length - start - end, ...blocks.slice(start, blocks.length - end).map(numberOf)]) - 1;
    documentNumbers.set(document, at);
    last = blocks;
    return at;
  };
  const after: number[] = [];
  const prior: number[] = [];
  documents.forEach((document, i) => {
    if (i > 0) prior.push(add(before[i - 1]!));
    after.push(add(document));
  });
  // The last block of that id, as `blockText` reads it.
  const blockOf = (document: TDocument, id: string): number => {
    const found = parts.blocks(document).findLast((block) => ids[numberOf(block)] === id);
    return found === undefined ? -1 : numberOf(found);
  };
  const history = [...byBlock].map(([id, positions]): [string, number[]] =>
    [id, positions.flatMap((position) => [position + 1, blockOf(before[position]!, id), blockOf(documents[position + 1]!, id)])]);
  return { format: 1, ids, texts, views, shells, documents: packed, after, before: prior, history };
}

const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
/** Whole numbers from `from` up to, not including, `below`. */
const areWithin = (value: unknown, from: number, below: number): value is number[] =>
  Array.isArray(value) && value.every((item) => Number.isSafeInteger(item) && item >= from && item < below);

/** Every number points at something that is there; anything else (a worker of another build) is not packed documents. */
function isPacked(value: unknown): value is PackedDocuments {
  if (typeof value !== "object" || value === null) return false;
  const { format, ids, texts, views, shells, documents, after, before, history } = value as Record<string, unknown>;
  if (format !== 1 || !isTexts(texts) || !isTexts(views) || !isTexts(shells)) return false;
  if (!Array.isArray(ids) || !ids.every((id) => id === null || typeof id === "string")) return false;
  const count = ids.length;
  if (texts.length !== count || views.length !== count || !Array.isArray(documents)) return false;
  let length = 0;
  for (const document of documents) {
    if (!areWithin(document, 0, Number.MAX_SAFE_INTEGER) || document.length < 3) return false;
    const [frame, start, removed] = document as [number, number, number];
    if (frame >= shells.length || start + removed > length || !areWithin(document.slice(3), 0, count)) return false;
    length += document.length - 3 - removed;
  }
  if (!areWithin(after, 0, documents.length) || !areWithin(before, 0, documents.length)) return false;
  if (after.length === 0 ? before.length !== 0 : before.length !== after.length - 1) return false;
  return Array.isArray(history) && history.every((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string") return false;
    const numbers: unknown = entry[1];
    return areWithin(numbers, -1, Number.MAX_SAFE_INTEGER) && numbers.length % 3 === 0 &&
      numbers.every((n, i) => (i % 3 === 0 ? n >= 1 && n < after.length : n < count));
  });
}

/** How far apart the documents are whose blocks are kept in full; the ones between are put together when asked for. */
const KEPT_EVERY = 64;

/** `null` when `value` is not packed documents. */
export function openDocuments(value: unknown): OpenDocuments | null {
  if (!isPacked(value)) return null;
  const { texts, views, shells, documents, after, before } = value;
  const next = (blocks: readonly number[], at: number): number[] => {
    const [, start, removed, ...come] = documents[at] as [number, number, number, ...number[]];
    return [...blocks.slice(0, start), ...come, ...blocks.slice(start + removed)];
  };
  const kept: (readonly number[])[] = [];
  let blocks: readonly number[] = [];
  documents.forEach((_, at) => {
    blocks = next(blocks, at);
    if (at % KEPT_EVERY === 0) kept.push(blocks);
  });
  // Playing asks for one document after another, so the last one asked for is a step away from the next.
  let recent: { at: number; blocks: readonly number[] } | null = null;
  const blocksOf = (at: number): readonly number[] => {
    const floor = at - (at % KEPT_EVERY);
    let from = recent !== null && recent.at <= at && recent.at >= floor ? recent : { at: floor, blocks: kept[floor / KEPT_EVERY]! };
    while (from.at < at) from = { at: from.at + 1, blocks: next(from.blocks, from.at + 1) };
    recent = from;
    return from.blocks;
  };
  const read = (at: number): JcsJsonValue => {
    const content = blocksOf(at).map((block) => JSON.parse(views[block]!) as JcsJsonValue);
    const frame = JSON.parse(shells[documents[at]![0]!]!) as { [key: string]: JcsJsonValue };
    return content.length === 0 ? frame : { ...frame, content };
  };
  const histories = new Map(value.history);
  const textOf = (block: number): string | null => (block < 0 ? null : texts[block]!);
  const pick = (numbers: readonly number[], index: number): number => {
    const at = Number.isSafeInteger(index) ? numbers[index] : undefined;
    if (at === undefined) throw new RangeError("replay: no change with that index");
    return at;
  };
  return {
    documentAt: (index) => read(pick(after, index)),
    documentBefore: (index) => read(pick(before, index - 1)),
    blockTexts: (blockId) => {
      const numbers = histories.get(blockId) ?? [];
      return Array.from({ length: numbers.length / 3 }, (_, i) =>
        ({ index: numbers[3 * i]!, before: textOf(numbers[3 * i + 1]!), after: textOf(numbers[3 * i + 2]!) }));
    },
  };
}
