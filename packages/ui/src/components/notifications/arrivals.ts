import type { NotificationEntry } from "./NotificationBell";

// What arrived and how it is said, with no word about how it was delivered (an inbox read today): the card only draws the result.

/** What the short card says: one new line, or how many came. */
export type Arrival = { readonly kind: "one"; readonly entry: NotificationEntry } | { readonly kind: "many"; readonly ids: readonly string[] };

export const arrivalIds = (arrival: Arrival | null): readonly string[] => (arrival === null ? [] : arrival.kind === "one" ? [arrival.entry.id] : arrival.ids);

/** The newest moment among the lines of the first read. A part of the inbox that failed then brings older lines later: those are not news. */
export function newestAt(entries: readonly NotificationEntry[]): number {
  return entries.reduce((newest, e) => Math.max(newest, e.at === undefined ? 0 : Date.parse(e.at) || 0), 0);
}

export const isNewer = (entry: NotificationEntry, baseline: number) => entry.at === undefined || !(Date.parse(entry.at) < baseline);

/** Several lines, or one more while a card still stands, share one card. */
export function joinArrivals(standing: Arrival | null, fresh: readonly NotificationEntry[]): Arrival | null {
  const ids = [...new Set([...arrivalIds(standing), ...fresh.map((e) => e.id)])];
  const only = fresh[0];
  if (only === undefined) return standing;
  return ids.length === 1 ? { kind: "one", entry: only } : { kind: "many", ids };
}

const pathOf = (href: string, base: string) => new URL(href, base).pathname.replace(/\/+$/, "");

/** Whether the page on the screen is the one the line leads to. */
export const leadsHere = (href: string, here: string) => pathOf(href, here) === pathOf(here, here);

/**
 * Tells the person's other tabs which lines this one has just shown, so none shows twice. Only opaque ids travel and nothing is kept.
 * Of two tabs that show the same line at the same moment, one gives way (`giveWay` is true there).
 */
export function shareSeen(onSeen: (ids: readonly string[], giveWay: boolean) => void): { tell: (ids: readonly string[]) => void; close: () => void } {
  if (typeof BroadcastChannel === "undefined") return { tell: () => {}, close: () => {} };
  const channel = new BroadcastChannel("ductura:notifications-seen");
  const me = Math.random();
  channel.onmessage = ({ data }: MessageEvent<{ from: number; ids: string[] }>) => onSeen(data.ids, data.from < me);
  return { tell: (ids) => channel.postMessage({ from: me, ids }), close: () => channel.close() };
}
