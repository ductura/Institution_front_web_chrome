import type { Transaction } from "@tiptap/pm/state";

// Which changes came from another writer (IP-3, foreign-steps.ts puts them in). Object identity only, as for stored
// documents (`isStoredLoad`): metadata could be set by any plugin or paste.
// The value says which of the transaction's steps are the other writer's: the rest take this writer's unconfirmed
// steps back and put them on again.
const foreign = new WeakMap<Transaction, ForeignPart>();

/**
 * Steps `[0, from)` take this writer's unconfirmed steps back, last first; `[from, to)` are the other writer's; the rest
 * put this writer's on again: `own[i]` says which of the unconfirmed steps, counted from the oldest, step `to + i` is.
 */
export type ForeignPart = { readonly from: number; readonly to: number; readonly own: readonly number[] };

/** Only `receiveForeignSteps` names a change so. */
export function asForeign(tr: Transaction, part: ForeignPart): void {
  foreign.set(tr, part);
}

/** True for a change that came from another writer; such a change is never this writer's own. */
export function isForeign(tr: Transaction): boolean {
  return foreign.has(tr);
}

/** What each step of such a change is; undefined for this writer's own change. */
export function foreignPart(tr: Transaction): ForeignPart | undefined {
  return foreign.get(tr);
}

/** How many of this writer's steps wait for the server after each change; only where several people write. */
const waiting = new WeakMap<Transaction, number>();

export function asWaiting(tr: Transaction, steps: number): void {
  waiting.set(tr, steps);
}

/** The number of this writer's unconfirmed steps after `tr`; undefined on a sheet one person writes. */
export function unconfirmedAfter(tr: Transaction): number | undefined {
  return waiting.get(tr);
}
