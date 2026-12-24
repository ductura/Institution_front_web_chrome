import type { Transaction } from "@tiptap/pm/state";

// Which changes came from another writer (IP-3, foreign-steps.ts puts them in). Object identity only, as for stored
// documents (`isStoredLoad`): metadata could be set by any plugin or paste.
// The value says which of the transaction's steps are the other writer's: the rest take this writer's unconfirmed
// steps back and put them on again.
const foreign = new WeakMap<Transaction, { from: number; to: number }>();

/** Only `receiveForeignSteps` names a change so. */
export function asForeign(tr: Transaction, part: { from: number; to: number }): void {
  foreign.set(tr, part);
}

/** True for a change that came from another writer; such a change is never this writer's own. */
export function isForeign(tr: Transaction): boolean {
  return foreign.has(tr);
}

/** The steps `[from, to)` of such a change that another writer made; undefined for this writer's own change. */
export function foreignPart(tr: Transaction): { from: number; to: number } | undefined {
  return foreign.get(tr);
}
