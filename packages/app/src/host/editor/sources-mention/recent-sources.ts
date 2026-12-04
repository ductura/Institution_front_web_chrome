// ED-CIJELI (r.506, prototype "Zadnje korišteni"): the sources cited last come first in the "@" menu.
// Kept on this device per work; a store that cannot be read or written leaves the document order.
const MAX_RECENT = 5;
/** Below this many sources the order is left alone: the prototype lists recents only for more than three. */
const MIN_SOURCES = 4;

export const recentKey = (workId: string) => `ductura.editor.recent-sources:${workId}`;

export function readRecent(store: Pick<Storage, "getItem"> | null, workId: string): string[] {
  try {
    const value: unknown = JSON.parse(store?.getItem(recentKey(workId)) ?? "[]");
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(store: Pick<Storage, "getItem" | "setItem"> | null, workId: string, sourceId: string): string[] {
  const next = [sourceId, ...readRecent(store, workId).filter((id) => id !== sourceId)].slice(0, MAX_RECENT);
  try {
    store?.setItem(recentKey(workId), JSON.stringify(next));
  } catch {
    /* the order simply stays as it was */
  }
  return next;
}

/** The recent sources first (newest first), the rest in their order; unchanged for a short list or no history. */
export function recentFirst<T extends { readonly id: string }>(items: readonly T[], recent: readonly string[]): T[] {
  if (items.length < MIN_SOURCES || recent.length === 0) return [...items];
  const first = recent.flatMap((id) => items.filter((item) => item.id === id));
  return [...first, ...items.filter((item) => !recent.includes(item.id))];
}
