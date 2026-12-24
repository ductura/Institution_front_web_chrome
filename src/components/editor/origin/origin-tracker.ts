/**
 * PM1-R01 (F4-PM1-R01): where each piece of the sheet's text came from, kept in
 * the editor while the student writes, so that every revision the server
 * confirms can be followed by its ranges of origin (`work.origin-segments.post`).
 *
 * - The kind of an insert is decided when it happens, from the source the
 *   evidence session already gives the change (`recordWithSource`), and never
 *   later. Text that came in without a key the editor confirmed is
 *   `unknown_input`, except a change the editor made itself (undo, redo, find
 *   and replace, a typographic conversion), the Literatura form, and text the
 *   application put in on the student's click (`asAppChange`), which takes the
 *   kind it declares. Nothing is counted as typed that was not.
 * - Ranges are ProseMirror positions mapped through every transaction; a newer
 *   insert takes its place from an older range, so ranges never overlap.
 * - Nothing here keeps text, a key or a time: a range is two positions and a
 *   kind. The text is read only to count code points when the ranges of a
 *   confirmed revision are laid over its blocks (`segmentsOf`).
 */

import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { isHistoryTransaction } from "@tiptap/pm/history";
import { Mapping, ReplaceStep } from "@tiptap/pm/transform";

import { BLOCK_ID, MAX_ORIGIN_SEGMENTS, type OriginSegment, type SegmentKind } from "@/client/origin-segments";
import { aiTransferOfTransaction, foreignPart, isDictation, isFindReplaceTransaction, isForeign, isStoredLoad } from "@/editor";
import { movedTextOf } from "@/editor/moved-text";

import { EarlierSheets } from "./undone-text";

/**
 * The transactions the application itself built on the student's click (a template's headings, "[izvor]", a spelling
 * fix, an imported file...), with the kind their text takes (null: none). Kept by the transaction's identity in this
 * module only: a meta a page script could set on any insert is never asked.
 */
const appChanges = new WeakMap<Transaction, SegmentKind | null>();

/** Declares `tr` text the application put in itself, taking `kind` (null: no kind of origin); returns `tr`. */
export function asAppChange<T extends Transaction>(tr: T, kind: SegmentKind | null = null): T {
  appChanges.set(tr, kind);
  return tr;
}

/** The same for a Tiptap chain: `editor.chain().command(appChange()).insertContent(...)` declares the chain's transaction. */
export const appChange = (kind: SegmentKind | null = null) => ({ tr }: { tr: Transaction }): boolean => {
  appChanges.set(tr, kind);
  return true;
};

/**
 * ORIG-PREMJESTI-WEB: text the application moved, copied or rebuilt on the student's click. `[from, to)` of
 * `tr.before` is now `[at, at + to - from)` of `tr.doc`, with the same text. The kinds it had go with it; a span
 * whose text is not the same there is `unknown_input`, never left without a kind.
 */
export type Carry = { readonly from: number; readonly to: number; readonly at: number };

/** The carries of a transaction, kept by its identity like `appChanges`. */
const carries = new WeakMap<Transaction, readonly Carry[]>();

/**
 * Declares that `tr` carries text of the sheet to another place (or rebuilds it in place); returns `tr`. Text the
 * transaction adds besides (the quotation marks around a quote) keeps no kind, unless it was declared otherwise.
 */
export function asCarry<T extends Transaction>(tr: T, moved: readonly Carry[]): T {
  carries.set(tr, [...(carries.get(tr) ?? []), ...moved]);
  if (!appChanges.has(tr)) appChanges.set(tr, null);
  return tr;
}

/**
 * ORIG-VRACANJE-WEB: a restore of a saved version. `blocks` is that version's text per block and `segments` the
 * ranges the server keeps for that very revision. The restored text takes those ranges; text between them keeps
 * no kind, as it had none in that version. A version with no range at all, or a block whose text is not that
 * version's, makes the restored text `unknown_input`, never text without a kind.
 */
export type Restored = { readonly blocks: ReadonlyMap<string, string>; readonly segments: readonly OriginSegment[] };

/** The restores, kept by the transaction's identity like `appChanges`. */
const restores = new WeakMap<Transaction, Restored>();

/** Declares `tr` the restore of a saved version with that version's ranges; returns `tr`. */
export function asRestore<T extends Transaction>(tr: T, restored: Restored): T {
  restores.set(tr, restored);
  if (!appChanges.has(tr)) appChanges.set(tr, null);
  return tr;
}

/**
 * The kind of a change from its evidence source (closed list of SRV-0910 a).
 * `import` and `ai-transfer` are the v4 sources (`EVIDENCE_SOURCES_V4`), which
 * no capture writes yet; they are named here so the kinds follow when it does.
 */
export function originOfSource(source: string | null): SegmentKind | null {
  switch (source) {
    case "editor":
    case "composition":
      return "typed";
    // ORIG-VRSTA-WEB: text that came in without a key the editor could confirm is never typed; it is marked so
    // the teacher sees the range (on the wire `pasted_unknown` with `unknownInput: true`).
    case "keyless-input":
    case "unattributed":
      return "unknown_input";
    case "paste":
    case "drop":
      return "pasted_unknown";
    case "import":
      return "imported_file";
    case "ai-transfer":
      return "assistant_inserted";
    default:
      return null;
  }
}

/** The typographic marks the editor's own input rules put in place of typed characters (quotes, dash, ellipsis). */
const TYPOGRAPHY = /^[„”‚’–… ]+$/u;

/**
 * A change the editor made itself, from what the student did in it, though no key names its text: undo and redo
 * (the text was there before), find and replace (the student wrote the replacement in the bar) and a typographic
 * conversion of what was just typed (`"` to `„`, ` - ` to ` – `, `...` to `…`). Its text keeps no new kind.
 */
export function isEditorOwnChange(transactions: readonly Transaction[]): boolean {
  if (transactions.some((tr) => isHistoryTransaction(tr) || isFindReplaceTransaction(tr))) return true;
  const steps = transactions.flatMap((tr) => tr.steps);
  return steps.length > 0 && steps.every((step) => {
    if (!(step instanceof ReplaceStep) || step.to - step.from > 3) return false;
    const text = step.slice.content.textBetween(0, step.slice.content.size);
    return text.length > 0 && TYPOGRAPHY.test(text);
  });
}

/**
 * The kind of one change: by its source, except a change the editor made itself, which keeps none, and the text of
 * a trusted IME composition (`composed`), which is typing (owner decision, 9. 12.: mobile keyboards and IMEs compose),
 * a phrase dictated in Ductura, which counts as typed (D-343), and keys the key pace watch marked (`paced`,
 * ED-NEMOGUC-UNOS-WEB, D-331), whose text is never typed. A phrase is known by its own transaction: of a change with
 * another transaction besides, this is the kind of the other text, and `apply` gives the phrase its own (`dictated`).
 */
export function originOfChange(group: readonly Transaction[], source: string | null, composed = false, paced = false): SegmentKind | null {
  // Only this student's part of the group: another writer's text takes no kind, whatever was pressed here meanwhile.
  const transactions = group.filter((tr) => !isForeign(tr));
  if (group.length > 0 && transactions.length === 0) return null;
  if (source === "editor" && paced) return "unknown_input";
  if (source === "unattributed" || source === "keyless-input") {
    // Text the application put in on the student's click is not input without a key: a stored document (a version,
    // the one kept in a conflict) keeps no new kind, an application change the kind it declared, and an accepted
    // assistant's text is the assistant's.
    if (transactions.some(isStoredLoad)) return null;
    const app = transactions.find((tr) => appChanges.has(tr));
    if (app !== undefined) return appChanges.get(app) ?? null;
    if (transactions.some((tr) => aiTransferOfTransaction(tr) !== undefined)) return "assistant_inserted";
  }
  if (source === "unattributed" && isEditorOwnChange(transactions)) return null;
  if (source === "keyless-input") {
    const changing = transactions.filter((tr) => tr.docChanged);
    if (changing.some(isDictation)) return changing.every(isDictation) ? "typed" : "unknown_input";
    if (composed) return "typed";
  }
  return originOfSource(source);
}

/** Whether `tr` itself wrote a dictated phrase, and no other declaration names its text. */
const dictated = (tr: Transaction): boolean =>
  isDictation(tr) && !isStoredLoad(tr) && !appChanges.has(tr) && aiTransferOfTransaction(tr) === undefined;

type Range = { readonly from: number; readonly to: number; readonly kind: SegmentKind };

/** Text a transaction put in: where it is after the whole transaction, and which of its steps put it there. */
type Inserted = { readonly from: number; readonly to: number; readonly step: number };

/** A carry as the seed replays it: `[from, to)` after `step` mapped steps is `[at, ...)` after `after` steps. */
type SeedCarry = { readonly step: number; readonly after: number; readonly from: number; readonly to: number; readonly at: number };

/** The sheet as it was before a change: its document, its ranges and the steps of the mapping since the load. */
type Earlier = { readonly doc: PmNode; readonly ranges: readonly Range[]; readonly others: readonly Range[]; readonly step: number | null };

/** A range of a stored revision in code points, to be placed on the loaded sheet. */
type Seed = { readonly blocks: ReadonlyMap<string, string>; readonly segments: readonly OriginSegment[] };

/** The text a canonical block contributes: its text children joined, as the server's `textBlocksOf`. */
export function canonicalTextBlocks(document: unknown): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
  const walk = (nodes: readonly unknown[]): void => {
    for (const node of nodes) {
      if (!isRecord(node) || !Array.isArray(node.children)) continue;
      const children = node.children as readonly unknown[];
      if (children.some((child) => isRecord(child) && Array.isArray(child.children))) { walk(children); continue; }
      if (typeof node.id !== "string") continue;
      out.set(node.id, children.map((child) => (isRecord(child) && child.type === "text" && typeof child.text === "string" ? child.text : "")).join(""));
    }
  };
  if (isRecord(document) && Array.isArray(document.nodes)) walk(document.nodes as readonly unknown[]);
  return out;
}

const points = (text: string): number => Array.from(text).length;

type LiveBlock = { readonly id: string; readonly pos: number; readonly node: PmNode; readonly text: string };

/** Every text block of the sheet with its id, its position and its text (text nodes only). */
function liveBlocks(doc: PmNode): LiveBlock[] {
  const out: LiveBlock[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const id = node.attrs.nodeId;
    if (typeof id === "string") {
      let text = "";
      node.forEach((child) => { if (child.isText) text += child.text ?? ""; });
      out.push({ id, pos, node, text });
    }
    return false;
  });
  return out;
}

/** The code point offset in `block` of the document position `at` (clamped to the block's content). */
function offsetIn(block: LiveBlock, at: number): number {
  const start = block.pos + 1;
  let count = 0;
  block.node.forEach((child, offset) => {
    const from = start + offset;
    if (!child.isText || from >= at) return;
    const text = child.text ?? "";
    count += points(text.slice(0, Math.min(text.length, at - from)));
  });
  return count;
}

/** The document position of the code point offset `at` in `block`, or null past its text. */
function positionIn(block: LiveBlock, at: number): number | null {
  const start = block.pos + 1;
  let left = at;
  let found: number | null = null;
  block.node.forEach((child, offset) => {
    if (found !== null || !child.isText) return;
    const chars = Array.from(child.text ?? "");
    if (left <= chars.length) {
      found = start + offset + chars.slice(0, left).join("").length;
      return;
    }
    left -= chars.length;
  });
  return found ?? (left === 0 ? start : null);
}

/**
 * The ranges of `ranges` laid over the text blocks of `doc`, in code points per
 * block, adjacent ranges of one kind joined. Only a block whose text is the
 * same in `confirmed` (the revision the server confirmed) is described: a block
 * typed into after that revision is left out until the next one, never sent
 * with offsets that would fit another text.
 */
export function segmentsOf(doc: PmNode, ranges: readonly Range[], confirmed: ReadonlyMap<string, string>): OriginSegment[] {
  const out: OriginSegment[] = [];
  for (const block of liveBlocks(doc)) {
    if (!BLOCK_ID.test(block.id) || confirmed.get(block.id) !== block.text || block.text.length === 0) continue;
    const from = block.pos + 1;
    const to = block.pos + block.node.nodeSize - 1;
    const pieces: OriginSegment[] = [];
    for (const range of ranges) {
      if (range.to <= from || range.from >= to) continue;
      const start = offsetIn(block, Math.max(range.from, from));
      const end = offsetIn(block, Math.min(range.to, to));
      if (end <= start) continue;
      const last = pieces[pieces.length - 1];
      if (last && last.kind === range.kind && last.end === start) pieces[pieces.length - 1] = { ...last, end };
      else pieces.push({ blockId: block.id, start, end, kind: range.kind });
    }
    out.push(...pieces);
  }
  return out.slice(0, MAX_ORIGIN_SEGMENTS);
}

/** `ranges` without the text of other writers: the seed's grow over whatever is put into their text. */
function withoutOthers(ranges: readonly Range[], others: readonly Range[]): readonly Range[] {
  return others.reduce((left, { from, to }) => paint(left, from, to, null), ranges);
}

/** What `originIn` says of a piece of text: only typed, of another kind, or not known now. */
export type TextOrigin = "typed" | "other" | "unknown";

/** The ranges as they were at one moment: what a confirmed revision is sent with, whatever is typed later. */
export type FrozenOrigins = {
  readonly doc: PmNode | null;
  readonly ranges: readonly Range[];
  /** Text other writers put in: it never goes out as this student's, whatever the ranges around it grew to. */
  readonly others: readonly Range[];
  /** Steps of the mapping since the load at that moment; null when the seed can no longer be placed. */
  readonly steps: number | null;
};

/** The origin ranges of one open sheet. */
export class OriginTracker {
  private ranges: Range[] = [];
  /** Text other writers put in since the load (its `kind` says nothing). No range of `ranges` or of the seed covers it. */
  private others: Range[] = [];
  private doc: PmNode | null = null;
  /** The document of the load (before the first change) and every step since, for placing a seed late. */
  private loaded: PmNode | null = null;
  private sinceLoad: Mapping | null = null;
  private seed: Seed | null = null;
  private seedDone = false;
  /** Kinds of the loaded text may be missing here: the server's ranges could not be read, or a change went by unseen. */
  private incomplete = false;
  /** The carries since the load, so that kinds that are only in the seed (an earlier session's) go with the text. */
  private seedCarries: SeedCarry[] = [];
  /** The last change and the ranges before it: a move the editor makes in two transactions reads them (`movedTextOf`). */
  private last: { readonly tr: Transaction; readonly ranges: readonly Range[]; readonly others: readonly Range[]; readonly step: number | null } | null = null;

  /** Where an undo or a redo lands: what it brings back takes the kinds it had there. */
  private readonly earlier = new EarlierSheets<Earlier>();

  /**
   * The ranges the server keeps for the revision the sheet was loaded at,
   * with the text of that revision's blocks. They are placed on the loaded
   * document and mapped through every change since, so a seed that arrives
   * after the student started typing still counts; a newer insert keeps its
   * own kind over them, and only a block whose loaded text is still that
   * revision's text takes them.
   */
  seedWith(blocks: ReadonlyMap<string, string>, segments: readonly OriginSegment[]): void {
    if (this.seedDone) return;
    this.seedDone = true;
    this.seed = { blocks, segments };
  }

  /** No seed is coming: the mapping kept for it is let go. `known`: the server said that it keeps no ranges. */
  dropSeed(known = false): void {
    this.seedDone = true;
    if (!known) this.incomplete = true;
    if (this.seed === null) this.sinceLoad = null;
  }

  /**
   * One editor change: every transaction of it, in order, with the kind of its source. `undoDepth`: the number of
   * events in the editor's history after it. Text that undo or redo brings back keeps the kinds it had; what cannot
   * be found on the earlier sheet is unknown_input, never without a kind.
   */
  apply(transactions: readonly Transaction[], kind: SegmentKind | null, undoDepth: number): void {
    const changing = transactions.filter((tr) => tr.docChanged);
    const first = changing[0];
    if (first === undefined) return;
    if (this.doc === null) {
      this.loaded = first.before;
      this.sinceLoad = this.seedDone && this.seed === null ? null : new Mapping();
    } else if (!first.before.eq(this.doc)) {
      // A change went by without passing here: the positions no longer fit.
      this.ranges = [];
      this.others = [];
      this.sinceLoad = null;
      this.incomplete = true;
      this.seedCarries = [];
      this.earlier.clear();
    }
    let left = false;
    for (const tr of changing) {
      const inserted: Inserted[] = [];
      tr.mapping.maps.forEach((map, index) => {
        const rest = tr.mapping.slice(index + 1);
        map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
          if (newEnd <= newStart) return;
          const from = rest.map(newStart, 1);
          const to = rest.map(newEnd, -1);
          if (to > from) inserted.push({ from, to, step: index });
        });
      });
      const part = foreignPart(tr);
      if (part !== undefined) {
        this.byOthers(tr, part, inserted);
        continue;
      }
      if (!left) this.earlier.leave({ doc: tr.before, ranges: this.ranges, others: this.others, step: this.sinceLoad?.maps.length ?? null }, undoDepth, changing.some(isHistoryTransaction));
      left = true;
      if (isHistoryTransaction(tr)) { this.bringBack(tr, inserted); continue; }
      const byEditor = movedTextOf(tr);
      // A move in two transactions takes its text from the document of the cut, if that was the change just before.
      const cut = byEditor?.cut && this.last?.tr === byEditor.cut ? this.last : null;
      const source = cut?.tr.before ?? tr.before;
      const step = cut ? cut.step : this.sinceLoad?.maps.length ?? null;
      const declared = [...(carries.get(tr) ?? []), ...(byEditor && (byEditor.cut === null || cut) ? byEditor.spans : [])];
      const moved = declared.filter((carry) => fits(source, tr.doc, carry));
      // A carry that does not fit its documents names no text: what the transaction put in is unknown_input.
      const own = moved.length < declared.length ? "unknown_input" : dictated(tr) ? "typed" : kind;
      // The kinds a carry takes along are read before the ranges move on.
      const taken = moved.map((carry) => ({ carry, same: sameText(source, tr.doc, carry), pieces: piecesOf(cut?.ranges ?? this.ranges, carry), others: piecesOf(cut?.others ?? this.others, carry) }));
      this.last = { tr, ranges: this.ranges, others: this.others, step: this.sinceLoad?.maps.length ?? null };
      this.moveOn(tr, inserted);
      for (const { from, to } of inserted) this.ranges = paint(this.ranges, from, to, own);
      for (const { carry, same, pieces, others } of taken) {
        const end = carry.at + carry.to - carry.from;
        if (!same) {
          this.ranges = paint(this.ranges, carry.at, end, "unknown_input");
          continue;
        }
        this.ranges = paint(this.ranges, carry.at, end, null);
        for (const piece of pieces) this.ranges = paint(this.ranges, piece.from, piece.to, piece.kind);
        for (const piece of others) this.others = paint(this.others, piece.from, piece.to, piece.kind);
        if (step !== null && this.sinceLoad !== null) this.seedCarries.push({ step, after: this.sinceLoad.maps.length, ...carry });
      }
      const restored = restores.get(tr);
      if (restored !== undefined) this.ranges = restoredRanges(this.ranges, tr.doc, inserted, restored);
    }
    if (!left) this.earlier.settle(undoDepth);
    this.doc = changing[changing.length - 1]!.doc;
  }

  /** The ranges follow an own change; what it put in (`inserted`) is no longer another writer's. */
  private moveOn(tr: Transaction, inserted: readonly Inserted[]): void {
    this.sinceLoad?.appendMapping(tr.mapping);
    this.ranges = mapRanges(this.ranges, tr.mapping);
    this.others = mapRanges(this.others, tr.mapping);
    for (const { from, to } of inserted) this.others = paint(this.others, from, to, null);
  }

  /**
   * Another writer's change: its text takes no kind of this student's, also in the middle of a range, and the
   * student's own keeps its kinds. `part` are its steps; the rest take the student's unconfirmed ones back and put them
   * on again (`receiveForeignSteps`), and there the mapping itself leads the ranges back to their text.
   */
  private byOthers(tr: Transaction, part: { from: number; to: number }, inserted: readonly Inserted[]): void {
    this.earlier.changedByOthers();
    this.moveOn(tr, inserted.filter(({ step }) => step >= part.to));
    let fresh: Range[] = [];
    for (const { from, to, step } of inserted) {
      // A deletion of the student's that could not be put on again: its text is back and the kinds are not.
      if (step < part.from) this.ranges = paint(this.ranges, from, to, "unknown_input");
      else fresh = paint(fresh, from, to, step < part.to ? "unknown_input" : null);
    }
    for (const { from, to, kind } of fresh) {
      this.ranges = paint(this.ranges, from, to, null);
      this.others = paint(this.others, from, to, kind);
    }
  }

  /** An undo or a redo: what it put in takes the kinds of the sheet it landed on. */
  private bringBack(tr: Transaction, inserted: readonly Inserted[]): void {
    const from = this.earlier.landed();
    const found = from === null ? [] : this.earlier.find(from, tr.doc, inserted);
    this.last = { tr, ranges: this.ranges, others: this.others, step: this.sinceLoad?.maps.length ?? null };
    this.moveOn(tr, inserted);
    inserted.forEach((span, index) => {
      const carry = found[index] ?? null;
      this.ranges = paint(this.ranges, span.from, span.to, carry === null ? "unknown_input" : null);
      if (from === null || carry === null) return;
      for (const piece of piecesOf(from.ranges, carry)) this.ranges = paint(this.ranges, piece.from, piece.to, piece.kind);
      for (const piece of piecesOf(from.others, carry)) this.others = paint(this.others, piece.from, piece.to, piece.kind);
      if (from.step !== null && this.sinceLoad !== null) this.seedCarries.push({ step: from.step, after: this.sinceLoad.maps.length, ...carry });
    });
  }

  /** The ranges now, kept as they are for a revision confirmed now. */
  freeze(): FrozenOrigins {
    return { doc: this.doc, ranges: [...this.ranges], others: [...this.others], steps: this.sinceLoad?.maps.length ?? null };
  }

  /** The ranges of `frozen` with the seed under them, laid over the blocks of the confirmed revision. */
  segmentsFrom(frozen: FrozenOrigins, confirmed: ReadonlyMap<string, string>): OriginSegment[] {
    if (frozen.doc === null) return [];
    return segmentsOf(frozen.doc, withoutOthers(this.withSeed(frozen.ranges, frozen.steps), frozen.others), confirmed);
  }

  /** The ranges of the last change's document, laid over the blocks of the confirmed revision. */
  segmentsFor(confirmed: ReadonlyMap<string, string>): OriginSegment[] {
    return this.segmentsFrom(this.freeze(), confirmed);
  }

  /**
   * Where the text of `[from, to)` of the sheet `doc` came from, for a change whose result keeps no ranges (a table's
   * cells): "typed" when nothing there has another kind or another writer, "unknown" while that cannot be said.
   */
  originIn(doc: PmNode, from: number, to: number): TextOrigin {
    if (this.doc !== null && !this.doc.eq(doc)) return "unknown";
    if (this.others.some((range) => range.to > from && range.from < to)) return "other";
    const ranges = this.doc === null ? this.seedOn(doc) : this.withSeed(this.ranges, this.sinceLoad?.maps.length ?? null);
    const here = ranges.filter((range) => range.to > from && range.from < to);
    if (here.some((range) => range.kind !== "typed")) return "other";
    if (this.seedDone && !this.incomplete) return "typed";
    // The start of the sheet is not known: only text typed since then is certain.
    let certain = true;
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText) return;
      const start = Math.max(from, pos);
      const end = Math.min(to, pos + node.nodeSize);
      if (under(here, start, end, "unknown_input").some((range) => range.kind !== "typed")) certain = false;
    });
    return certain ? "typed" : "unknown";
  }

  /**
   * The seed's ranges on the loaded sheet; a block whose text is no longer that revision's takes none. A range without
   * a place leaves the start of the sheet not fully known (`originIn`).
   */
  private seedOn(loaded: PmNode): Range[] {
    const { seed } = this;
    if (seed === null) return [];
    const blocks = new Map(liveBlocks(loaded).map((block) => [block.id, block]));
    const out: Range[] = [];
    for (const segment of seed.segments) {
      const block = blocks.get(segment.blockId);
      const fits = block !== undefined && seed.blocks.get(segment.blockId) === block.text;
      const start = fits ? positionIn(block, segment.start) : null;
      const end = fits ? positionIn(block, segment.end) : null;
      if (start !== null && end !== null && end > start) out.push({ from: start, to: end, kind: segment.kind });
      else this.incomplete = true;
    }
    return out;
  }

  private withSeed(ranges: readonly Range[], steps: number | null): readonly Range[] {
    const { seed, loaded, sinceLoad } = this;
    if (seed === null || loaded === null || sinceLoad === null || steps === null || steps > sinceLoad.maps.length) return ranges;
    let seeded = this.seedOn(loaded);
    // The seed is mapped step by step, and at every carry its kinds are copied along with the text. A carry may take
    // from a sheet long gone (an undo), so the seed is kept as it was at every step a carry takes from.
    const due = this.seedCarries.filter((carry) => carry.after <= steps);
    const sources = new Set(due.map((carry) => carry.step));
    const seededAt = new Map<number, Range[]>();
    let at = 0;
    for (const point of [...new Set([...sources, ...due.map((carry) => carry.after), steps])].sort((a, b) => a - b)) {
      seeded = mapRanges(seeded, sinceLoad.slice(at, point));
      at = point;
      for (const carry of due) {
        if (carry.after !== point) continue;
        const copies = piecesOf(seededAt.get(carry.step) ?? [], carry);
        seeded = [...paint(seeded, carry.at, carry.at + carry.to - carry.from, null), ...copies];
      }
      if (sources.has(point)) seededAt.set(point, seeded);
    }
    let out = [...ranges];
    for (const range of seeded) out = under(out, range.from, range.to, range.kind);
    return out;
  }
}

/** `ranges` with the text a restore put in (`inserted`) taking the ranges of the restored version (`Restored`). */
function restoredRanges(ranges: readonly Range[], doc: PmNode, inserted: readonly { from: number; to: number }[],
  { blocks, segments }: Restored): Range[] {
  let out = [...ranges];
  const unknown = (from: number, to: number): void => {
    for (const range of inserted) {
      const start = Math.max(from, range.from);
      const end = Math.min(to, range.to);
      if (end > start) out = paint(out, start, end, "unknown_input");
    }
  };
  if (segments.length === 0) {
    for (const { from, to } of inserted) out = paint(out, from, to, "unknown_input");
    return out;
  }
  for (const block of liveBlocks(doc)) {
    const start = block.pos + 1;
    const end = start + block.node.content.size;
    if (blocks.get(block.id) !== block.text) { unknown(start, end); continue; }
    const placed = segments.filter((segment) => segment.blockId === block.id).map((segment) => {
      const from = positionIn(block, segment.start);
      const to = positionIn(block, segment.end);
      return from === null || to === null || to <= from ? null : { from, to, kind: segment.kind };
    });
    // A range that does not fit the version's own text names nothing there: the whole block is unknown_input.
    if (placed.some((range) => range === null)) { unknown(start, end); continue; }
    for (const { from, to, kind } of placed as Range[]) {
      for (const range of inserted) {
        const a = Math.max(from, range.from);
        const b = Math.min(to, range.to);
        if (b > a) out = paint(out, a, b, kind);
      }
    }
  }
  return out;
}

/** `ranges` mapped through `mapping`; a range whose text is gone is dropped. */
function mapRanges(ranges: readonly Range[], mapping: Mapping): Range[] {
  return ranges
    .map((range) => ({ ...range, from: mapping.map(range.from, 1), to: mapping.map(range.to, -1) }))
    .filter((range) => range.to > range.from);
}

/** A carry whose spans lie inside the documents before and after its transaction. */
function fits(before: PmNode, after: PmNode, { from, to, at }: Carry): boolean {
  return from >= 0 && to > from && to <= before.content.size && at >= 0 && at + to - from <= after.content.size;
}

/** Whether the carried span has the same text (and the same size) in the documents before and after. */
function sameText(before: PmNode, after: PmNode, { from, to, at }: Carry): boolean {
  const text = (doc: PmNode, start: number) => doc.textBetween(start, start + to - from, "\n", "\ufffc");
  return text(before, from) === text(after, at);
}

/** The parts of `ranges` inside the carry's source, put at its target. */
function piecesOf(ranges: readonly Range[], { from, to, at }: Carry): Range[] {
  const shift = at - from;
  return ranges
    .filter((range) => range.to > from && range.from < to)
    .map((range) => ({ kind: range.kind, from: Math.max(range.from, from) + shift, to: Math.min(range.to, to) + shift }));
}

/** `ranges` with `[from, to)` taking `kind` (or no kind) over whatever was there. */
function paint(ranges: readonly Range[], from: number, to: number, kind: SegmentKind | null): Range[] {
  const next: Range[] = [];
  for (const range of ranges) {
    if (range.to <= from || range.from >= to) { next.push(range); continue; }
    if (range.from < from) next.push({ ...range, to: from });
    if (range.to > to) next.push({ ...range, from: to });
  }
  if (kind !== null) next.push({ from, to, kind });
  return next.sort((a, b) => a.from - b.from);
}

/** `ranges` with `[from, to)` taking `kind` only where no range is: a newer insert keeps its own kind. */
function under(ranges: readonly Range[], from: number, to: number, kind: SegmentKind): Range[] {
  const gaps: Range[] = [];
  let at = from;
  for (const range of [...ranges].sort((a, b) => a.from - b.from)) {
    if (range.to <= at || range.from >= to) continue;
    if (range.from > at) gaps.push({ from: at, to: range.from, kind });
    at = Math.max(at, range.to);
  }
  if (at < to) gaps.push({ from: at, to, kind });
  return [...ranges, ...gaps].sort((a, b) => a.from - b.from);
}
