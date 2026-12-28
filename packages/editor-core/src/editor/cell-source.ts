/**
 * ED-CELIJA-PODRIJETLO (plan Ductus#2088): what one trusted DOM event may explain in a table cell. A cell is a part of
 * the table's attributes, so writing in it replaces the whole table and the step holds no inserted text. The change is
 * therefore read by comparing the cells before and after, never from the slice, and an event counts only when it
 * explains the whole difference of the cell or pasted range it came to. Everything here is pure; `source.ts` watches and decides.
 */
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";

const CELL = "td[data-row], th[data-row]";

/** The node each drawn table shows now; `table-view.ts` puts its own element here. */
const drawnTables = new WeakMap<Element, () => PmNode>();
export function registerTable(dom: Element, node: () => PmNode): void {
  drawnTables.set(dom, node);
}

/** The cell an event came to, with the table and the stored text as they were then. */
export type SeenCell = { readonly element: Element; readonly node: PmNode; readonly row: number; readonly column: number; readonly text: string };

export function cellOfEvent(target: EventTarget | null): SeenCell | null {
  const element = (target as Partial<Element> | null)?.closest?.(CELL);
  const table = element?.closest("[data-atom=\"table\"]");
  const node = table ? drawnTables.get(table)?.() : undefined;
  if (!element || !node) return null;
  const row = Number(element.getAttribute("data-row"));
  const column = Number(element.getAttribute("data-col"));
  return { element, node, row, column, text: rowsOf(node)[row]?.[column] ?? "" };
}

const rowsOf = (node: PmNode) => (node.attrs.rows ?? []) as readonly (readonly string[])[];

/** The emptying of a chosen range is never typing, even when only one of its cells held text. Marked by identity, like the marks in `source.ts`. */
const rangeEmptied = new WeakSet<Transaction>();
export function asRangeEmptied<T extends Transaction>(tr: T): T {
  rangeEmptied.add(tr);
  return tr;
}

// A grid paste must be the same clipboard event observed in capture and a single replacement
// of the table. Neither the clipboard nor any of its text stays attached to the transaction.
const clipboardKeys = new WeakMap<DataTransfer, object>();
const gridPastes = new WeakMap<Transaction, object>();
export function cellPasteKey(data: DataTransfer): object {
  let key = clipboardKeys.get(data);
  if (!key) { key = {}; clipboardKeys.set(data, key); }
  return key;
}

export function asCellPaste(tr: Transaction, data: DataTransfer): Transaction {
  gridPastes.set(tr, cellPasteKey(data));
  return tr;
}

type CellText = { readonly row: number; readonly column: number; readonly before: string; readonly after: string };
export type TableChange = {
  readonly node: PmNode;
  /** The cells whose text changed; null when the change is not only of cell texts. */
  readonly cells: readonly CellText[] | null;
  readonly range: boolean;
  readonly paste?: { key: object; after: PmNode };
};

/** The change of a table that stays the same table, or null when the change rewrites none. */
export function tableChangeOf(transactions: readonly Transaction[]): TableChange | null {
  let found: { before: PmNode; after: PmNode } | null = null;
  let steps = 0;
  let paste: object | undefined;
  for (const tr of transactions) {
    for (const [j, step] of tr.steps.entries()) {
      steps += 1;
      if (!(step instanceof ReplaceStep) || step.to !== step.from + 1 || step.slice.content.childCount !== 1) continue;
      const after = step.slice.content.firstChild!;
      const before = tr.docs[j]!.nodeAt(step.from);
      if (after.type.name !== "table" || before?.type !== after.type || before.attrs.nodeId !== after.attrs.nodeId) continue;
      found ??= { before, after };
      paste = gridPastes.get(tr);
    }
  }
  if (found === null) return null;
  const range = transactions.some((tr) => rangeEmptied.has(tr));
  if (paste && steps === 1 && !range) return { node: found.before, cells: null, range, paste: { key: paste, after: found.after } };
  return { node: found.before, cells: steps === 1 ? changedCells(found.before, found.after) : null, range };
}

function changedCells(before: PmNode, after: PmNode): CellText[] | null {
  const old = rowsOf(before);
  const now = rowsOf(after);
  const rest = ({ attrs }: PmNode) => JSON.stringify(Object.keys(attrs).sort().map((key) => (key === "rows" ? null : [key, attrs[key]])));
  if (rest(before) !== rest(after) || old.length !== now.length || old.some((line, r) => line.length !== now[r]!.length)) return null;
  return old.flatMap((line, row) => line.flatMap((text, column) => {
    const next = now[row]![column]!;
    return next === text ? [] : [{ row, column, before: text, after: next }];
  }));
}

/** Every kind of space the browser puts in a cell, as one. The length stays the same. */
export const plain = (text: string) => text.replace(/[\u00a0\r\n]/gu, " ");
export const spacesAtEnd = (text: string) => plain(text).length - plain(text).trimEnd().length;
const spacesAtStart = (text: string) => plain(text).length - plain(text).trimStart().length;

/** Whether one continuous part went away and nothing came. */
export function removesOnePart(old: string, now: string): boolean {
  if (now.length >= old.length) return false;
  let start = 0;
  while (start < now.length && old[start] === now[start]) start += 1;
  return old.endsWith(now.slice(start));
}

/**
 * Whether the cell is the old one with `data` put in at one place, or over one continuous part. The document trims the
 * cell's edges, so `data` may lose its spaces there, and it may bring up to `spaces` typed before it at the cell's end.
 */
export function putsIn(old: string, now: string, data: string, spaces: number): boolean {
  if (data === "") return false;
  if (data.trim() === "" && removesOnePart(old, now)) return true;
  const fits = (part: string, k: number) => {
    const before = now.slice(0, k);
    const after = now.slice(k + part.length);
    return before.length + after.length <= old.length && old.startsWith(before) && old.endsWith(after);
  };
  for (let count = 0; count <= spaces; count += 1) {
    const whole = " ".repeat(count) + data;
    for (const part of new Set([whole, whole.trimEnd(), whole.trimStart(), whole.trim()])) {
      if (part === "") continue;
      const cutStart = !whole.startsWith(part);
      const cutEnd = !whole.endsWith(part);
      for (let k = now.indexOf(part); k !== -1; k = now.indexOf(part, k + 1)) {
        if (cutStart && k !== 0) break;
        if ((cutEnd || count > 0) && k + part.length !== now.length) continue;
        if (fits(part, k)) return true;
      }
    }
  }
  return false;
}

/** Whether the part that changed reads, with the text around it, as `whole` (a composition or a suggestion, F-131). */
export function completesCell(old: string, now: string, whole: string, spaces: number): boolean {
  const shorter = Math.min(old.length, now.length);
  let prefix = 0;
  while (prefix < shorter && old[prefix] === now[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < shorter && old[old.length - 1 - suffix] === now[now.length - 1 - suffix]) suffix += 1;
  // Repeated letters leave more than one place where the smallest part can have changed.
  for (let at = prefix + suffix >= shorter ? shorter - suffix : prefix; at <= prefix; at += 1) {
    const to = now.length - Math.min(suffix, shorter - at);
    const after = now.slice(to);
    for (let brought = 0; brought <= (after === "" ? spaces : 0); brought += 1) {
      if (now.slice(at, at + brought).trim() !== "") break;
      const text = now.slice(at + brought, to);
      if (text === "") continue;
      const before = now.slice(0, at + brought);
      for (let k = whole.indexOf(text); k !== -1; k = whole.indexOf(text, k + 1)) {
        const rest = whole.slice(k + text.length);
        if (before.endsWith(whole.slice(0, k)) && (after.startsWith(rest) || (after === "" && rest.trim() === ""))) return true;
      }
    }
  }
  return false;
}

/**
 * How many spaces at the end of the drawn cell are known: typed or kept by trusted events, but trimmed by the document.
 * `known` are those before the event and the ones it brought; what the event removed may leave spaces the document had.
 */
export function spacesKept(cell: SeenCell, stored: string, known: number): number {
  const drawn = spacesAtEnd(cell.element.textContent ?? "");
  const old = plain(cell.text);
  const had = old.startsWith(plain(stored)) ? spacesAtStart(old.slice(stored.length)) : 0;
  return drawn <= known + had ? drawn : 0;
}
