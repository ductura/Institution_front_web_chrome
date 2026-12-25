/**
 * What undo and redo bring back comes from the sheet as it was, so it takes the kinds of origin it had there
 * (origin-tracker.ts). Without this, pasted text that was cut or moved would come back with no kind at all.
 *
 * The history says only how many of its events are left (`undoDepth`). The last sheet seen with each number is
 * exactly where an undo or a redo that ends at that number lands, so at most one sheet per event is kept, never one
 * per key. The number is only a pointer: every span is compared with the sheet it points at, and a span that is not
 * there is not taken. Two equal sheets of different origin (a phrase pasted, removed, then typed) stay apart.
 * One case cannot be told apart: a change outside the history between a cut and its undo, right beside the same text
 * standing twice in a row. The two spans read the same, so the kinds of one may go to the other.
 *
 * Another writer's change is such a change and can stand anywhere, on both sides at once. After one, a span is taken
 * only from the single place on the earlier sheet that reads the same (`onlyPlaceOf`); else its kind is not known.
 */
import type { Node as PmNode } from "@tiptap/pm/model";

type Span = { readonly from: number; readonly to: number };
/** `[from, to)` of the earlier sheet is at `at` now. */
export type Returned = Span & { readonly at: number };

export class EarlierSheets<T extends { readonly doc: PmNode }> {
  private sheets: (T | undefined)[] = [];
  private depth: number | null = null;
  /** The sheets another writer has changed since. */
  private passed = new Set<T>();

  /** `sheet` is about to change; afterwards the history has `depth` events. `history`: the change is an undo or a redo. */
  leave(sheet: T, depth: number, history: boolean): void {
    // The first change seen: an ordinary one starts an event, so the sheet before it had one fewer.
    const before = this.depth ?? Math.max(0, history ? depth : depth - 1);
    this.sheets[before] = sheet;
    // The history drops its oldest events many at once; an ordinary change never lowers their number otherwise.
    if (!history && depth < before) this.sheets.splice(0, before + 1 - depth);
    this.depth = depth;
  }

  /**
   * Another writer changed the sheet: positions no longer say where a text was on the sheets before it, except on
   * those in `anew`, which are known as they would be had the other's change come first.
   */
  changedByOthers(anew: ReadonlyMap<T, T>): void {
    this.passed = new Set(this.sheets.filter((sheet) => sheet !== undefined && !anew.has(sheet)) as T[]);
    this.sheets = this.sheets.map((sheet) => (sheet && anew.get(sheet)) ?? sheet);
  }

  /** The history has `depth` events after a change that was only another writer's: a rebase may drop some of them. */
  settle(depth: number): void {
    if (this.depth === null || depth === this.depth) return;
    this.sheets = [];
    this.passed.clear();
    this.depth = depth;
  }

  /** Where `spans` of `now` were on `sheet`, one this holds. */
  find(sheet: T, now: PmNode, spans: readonly Span[]): (Returned | null)[] {
    return this.passed.has(sheet) ? spans.map((span) => onlyPlaceOf(sheet.doc, now, span)) : returnedFrom(sheet.doc, now, spans);
  }

  /** The sheet an undo or a redo just landed on. */
  landed(): T | null {
    return this.depth === null ? null : this.sheets[this.depth] ?? null;
  }

  clear(): void {
    this.sheets = [];
    this.passed.clear();
    this.depth = null;
  }
}

const textIn = (doc: PmNode, { from, to }: Span): string => doc.textBetween(from, to, "\n", "\ufffc");

/**
 * Where each of `spans` of `now` was in `earlier`. The two are the same sheet, except where a change that undo does
 * not take back came between; a span on one side of that difference is still found, one inside it is not (null).
 */
export function returnedFrom(earlier: PmNode, now: PmNode, spans: readonly Span[]): (Returned | null)[] {
  const start = earlier.content.findDiffStart(now.content);
  const end = start === null ? null : earlier.content.findDiffEnd(now.content);
  return spans.map((span) => {
    const at = (shift: number): Returned | null => {
      const source = { from: span.from + shift, to: span.to + shift };
      return source.from >= 0 && source.to <= earlier.content.size && textIn(earlier, source) === textIn(now, span) ? { ...source, at: span.from } : null;
    };
    if (start === null || span.to <= start) return at(0);
    if (end && span.from >= Math.max(end.b, start)) return at(end.a - end.b);
    // Only attributes or marks differ (a renumbered label): the positions are the same if all the text between is.
    const same = earlier.content.size === now.content.size
      && textIn(earlier, { from: 0, to: earlier.content.size }) === textIn(now, { from: 0, to: now.content.size });
    return same ? at(0) : null;
  });
}

/** The place of `span` of `now` on `earlier` if its text, inside one block, stands there exactly once; else null. */
export function onlyPlaceOf(earlier: PmNode, now: PmNode, span: Span): Returned | null {
  const $from = now.resolve(span.from);
  if (!$from.parent.isTextblock || span.to > $from.end()) return null;
  const text = textIn(now, span);
  const places: number[] = [];
  earlier.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // One character for every position, so an index in the text is an offset in the block.
    const block = node.textBetween(0, node.content.size, "\n", "\ufffc");
    for (let at = block.indexOf(text); at !== -1 && places.length < 2; at = block.indexOf(text, at + 1)) places.push(pos + 1 + at);
    return false;
  });
  const source = { from: places[0] ?? 0, to: (places[0] ?? 0) + span.to - span.from };
  return places.length === 1 && textIn(earlier, source) === text ? { ...source, at: span.from } : null;
}
