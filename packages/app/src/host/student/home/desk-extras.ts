/**
 * STE-ZAD-2: three things the list of Moji zadaci can do, as logic over the rows the home already builds (the look is
 * Design Studio's): the mark "Novo" on a task this browser has not shown before, "Sakrij gotove" with one line for
 * what it hides, and the student's own order by dragging (or by keyboard, one place at a time).
 *
 * What was shown and the own order hold assignment ids, so they are the person's own notes: their keys are under
 * TASKS_KEY_PREFIX, which src/client/device-forget.ts puts aside at sign-out with the other personal notes. Nothing of
 * it goes to the server; a blocked or broken store reads as "nothing kept".
 */
import { hrCount } from "@ductura/ui";

import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import { addDays, weekStart, zagrebDayOf } from "./week";

export const TASKS_KEY_PREFIX = "ductura.tasks.v1:";
const SEEN_KEY = `${TASKS_KEY_PREFIX}seen`;
const ORDER_KEY = `${TASKS_KEY_PREFIX}order`;
/** Far beyond any student's tasks; a longer kept list is not trusted. */
const MAX_IDS = 1000;

type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };

function readIds(key: string, store: Store | null): string[] | null {
  try {
    const raw = store?.getItem(key);
    if (raw === null || raw === undefined) return null;
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > MAX_IDS || !value.every((id) => typeof id === "string" && id !== "")) return null;
    return [...new Set(value as string[])];
  } catch {
    return null;
  }
}

function writeIds(key: string, ids: readonly string[], store: Store | null): void {
  try { store?.setItem(key, JSON.stringify(ids.slice(0, MAX_IDS))); } catch { /* kept for this visit only */ }
}

// "Novo"

/** The ids this browser has shown, or null before the list was ever shown here. */
export const readSeen = (store: Store | null = local()): ReadonlySet<string> | null => {
  const ids = readIds(SEEN_KEY, store);
  return ids === null ? null : new Set(ids);
};

/**
 * The open tasks to mark "Novo": not shown here before and not submitted. The first time the list is shown on this
 * browser nothing is new, or every task would be.
 */
export function newIds(rows: readonly Pick<TaskRow, "id" | "kind">[], seen: ReadonlySet<string> | null): ReadonlySet<string> {
  if (seen === null) return new Set();
  return new Set(rows.filter((row) => row.kind !== "predano" && !seen.has(row.id)).map((row) => row.id));
}

/** Remembers the rows now shown; only the current ones are kept, so the list never grows past the tasks there are. */
export const writeSeen = (rows: readonly Pick<TaskRow, "id">[], store: Store | null = local()): void => writeIds(SEEN_KEY, rows.map((row) => row.id), store);

// "Sakrij gotove"

/** Without the submitted rows when `hide`; `hidden` counts them for the one line that stands in their place. */
export function withoutDone<R extends Pick<TaskRow, "kind">>(rows: readonly R[], hide: boolean): { rows: readonly R[]; hidden: number } {
  if (!hide) return { rows, hidden: 0 };
  const shown = rows.filter((row) => row.kind !== "predano");
  return { rows: shown, hidden: rows.length - shown.length };
}

/** "7 gotovih": the one line in place of the hidden submitted works; nothing when none is hidden. */
export const hiddenLine = (hidden: number): string | null => (hidden > 0 ? hrCount(hidden, t.desk.doneForms) : null);

// STE-ZAD-1: the filter "Samo ovaj tjedan / Sve"; "Sakrij gotove" is remembered the same way.

const flag = (name: string) => ({
  read: (store: Store | null = local()): boolean => { try { return store?.getItem(`${TASKS_KEY_PREFIX}${name}`) === "1"; } catch { return false; } },
  write: (on: boolean, store: Store | null = local()): void => { try { store?.setItem(`${TASKS_KEY_PREFIX}${name}`, on ? "1" : "0"); } catch { /* kept for this visit only */ } },
});
export const weekOnly = flag("week");
export const hideDone = flag("hide-done");
export const hideBlank = flag("hide-blank");

/**
 * The open tasks of this week: due by its Sunday in Zagreb. A passed deadline still waits for the student and a task
 * without a deadline cannot be placed, so both stay.
 */
export function ofThisWeek(row: Pick<TaskRow, "dueAt">, now: number): boolean {
  const due = Number.isNaN(Date.parse(row.dueAt)) ? null : zagrebDayOf(Date.parse(row.dueAt));
  const today = zagrebDayOf(now);
  return due === null || today === null || due <= addDays(weekStart(today), 6);
}

// The own order

export const readOrder = (store: Store | null = local()): readonly string[] => readIds(ORDER_KEY, store) ?? [];
export const writeOrder = (order: readonly string[], store: Store | null = local()): void => writeIds(ORDER_KEY, order, store);

/**
 * The rows in the student's own order: the ordered ones first, as placed; a task not placed yet (a new one) follows
 * in the order it came. An id of a task that is gone is passed over.
 */
export function inOwnOrder<R extends Pick<TaskRow, "id">>(rows: readonly R[], order: readonly string[]): R[] {
  const place = new Map(order.map((id, i) => [id, i] as const));
  const placed = rows.filter((row) => place.has(row.id)).sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  return [...placed, ...rows.filter((row) => !place.has(row.id))];
}

/**
 * The order after moving `id` to `index` of the list as shown (`rows`, in own order). The whole shown list becomes the
 * order, so every task has its place from then on. An unknown id leaves the order as it was; the index is clamped.
 */
export function moveTo(rows: readonly Pick<TaskRow, "id">[], order: readonly string[], id: string, index: number): string[] {
  const ids = inOwnOrder(rows, order).map((row) => row.id);
  const from = ids.indexOf(id);
  if (from < 0) return [...order];
  ids.splice(from, 1);
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, id);
  return ids;
}

/** What a screen reader hears after a move: "{title} je sada na mjestu 2 od 5." */
export function movedText(rows: readonly Pick<TaskRow, "id" | "title">[], order: readonly string[], id: string): string | null {
  const list = inOwnOrder(rows, order);
  const at = list.findIndex((row) => row.id === id);
  return at < 0 ? null : t.desk.moved.replace("{title}", list[at]!.title).replace("{n}", String(at + 1)).replace("{total}", String(list.length));
}

/** One place up (-1) or down (+1): the keyboard way to the same order as dragging. */
export function moveBy(rows: readonly Pick<TaskRow, "id">[], order: readonly string[], id: string, by: -1 | 1): string[] {
  const at = inOwnOrder(rows, order).findIndex((row) => row.id === id);
  return at < 0 ? [...order] : moveTo(rows, order, id, at + by);
}
