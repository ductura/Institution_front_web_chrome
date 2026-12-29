// LIT-PROVJERA-POSTOJANJA-LOGIKA: the state of each source in the literature list, for the student's panel and the
// teacher's overview alike. The verdict is the server's (Crossref, Lekta's thresholds); here it only becomes a state.
// The row rule is Lekta's existenceCellHtml (verify-badges.ts): a retraction shows only beside "found", the matched
// title only beside "found" and "weak"; model.test.ts holds the two together. The counts come from Lekta. No share,
// score or judgement of the work comes out of this: a state says what Crossref holds for one source.
import { readExistence, type ExistenceCall, type ExistenceRead, type Retraction } from "./contract";
import { existenceEventProps, type LektaVerdict } from "./lekta-existence.mjs";
import { existenceQuery, queryKey, type ExistenceQuery } from "./query";

export type ReferenceState =
  | { readonly kind: "found"; readonly matchedTitle: string | null; readonly retraction: Retraction | null }
  | { readonly kind: "weak"; readonly matchedTitle: string | null }
  | { readonly kind: "notFound" }
  | { readonly kind: "notIndexed" }
  /** A web page: Crossref indexes none, so it is not asked. */
  | { readonly kind: "web" }
  /** Not asked or no answer (no title, the server or Crossref unavailable, over the limit). */
  | { readonly kind: "unchecked" };

export type SourceRecord = { readonly id: string; readonly raw: Record<string, unknown> };

export type LiteratureCheck =
  | { readonly kind: "done"; readonly states: ReadonlyMap<string, ReferenceState> }
  | { readonly kind: "signedOut" }
  | { readonly kind: "stopped" };

/** Distinct queries asked in one check; the server asks Crossref about once a second, so a longer list waits too long. */
export const MAX_QUERIES = 80;

export function stateOf(read: ExistenceRead): ReferenceState {
  if (read.kind !== "answer") return { kind: "unchecked" };
  const matchedTitle = read.matchedTitle ?? null;
  switch (read.verdict) {
    case "found": return { kind: "found", matchedTitle, retraction: read.retraction ?? null };
    case "weak": return { kind: "weak", matchedTitle };
    case "not-found": return { kind: "notFound" };
    case "not-indexed": return { kind: "notIndexed" };
  }
}

/**
 * Asks about every source in turn, one distinct query at a time. Answers are kept in `memo` (by query), so a second
 * check of the same list asks only what is new; an unavailable marker only queues a retry behind queries not yet attempted. A session
 * that ends stops the check ("signedOut"); a `signal` that aborts stops it between two reads ("stopped").
 */
export async function checkLiterature(
  sources: readonly SourceRecord[],
  call: ExistenceCall,
  options: { readonly signal?: AbortSignal; readonly memo?: Map<string, ExistenceRead> } = {},
): Promise<LiteratureCheck> {
  const memo = options.memo ?? new Map<string, ExistenceRead>();
  const states = new Map<string, ReferenceState>();
  // Group duplicates before any request, including failures. On continuation, new queries
  // go first and failed ones follow in attempt order. Keep the original display order.
  const retries = new Map<string, number>();
  for (const [key, read] of memo) if (read.kind === "unavailable") retries.set(key, retries.size + 1);
  const pending = new Map<string, { query: ExistenceQuery; ids: string[] }>();
  for (const source of sources) {
    if (states.has(source.id)) continue;
    if (source.raw.type === "web") { states.set(source.id, { kind: "web" }); continue; }
    states.set(source.id, { kind: "unchecked" });
    const query = existenceQuery(source.raw);
    if (!query) continue;
    const key = queryKey(query);
    const cached = memo.get(key);
    if (cached?.kind === "answer") {
      states.set(source.id, stateOf(cached));
      continue;
    }
    const group = pending.get(key);
    if (group) group.ids.push(source.id);
    else pending.set(key, { query, ids: [source.id] });
  }
  const queue = [...pending].sort(([a], [b]) => (retries.get(a) ?? 0) - (retries.get(b) ?? 0));
  for (const [key, { query, ids }] of queue.slice(0, MAX_QUERIES)) {
    if (options.signal?.aborted) return { kind: "stopped" };
    const read = await readExistence(call, query);
    if (options.signal?.aborted) return { kind: "stopped" };
    if (read.kind === "signedOut") return { kind: "signedOut" };
    memo.delete(key);
    memo.set(key, read);
    for (const id of ids) states.set(id, stateOf(read));
  }
  return { kind: "done", states };
}

function lektaRow(state: ReferenceState): { verdict: LektaVerdict; retraction?: Retraction } {
  switch (state.kind) {
    case "found": return state.retraction ? { verdict: "found", retraction: state.retraction } : { verdict: "found" };
    case "weak": return { verdict: "weak" };
    case "notFound": return { verdict: "not-found" };
    case "notIndexed": return { verdict: "not-indexed" };
    default: return { verdict: "unchecked" };
  }
}

/** How many sources were found, not found and found but retracted (Lekta's counts), and how many were checked at all. */
export function stateCounts(states: ReadonlyMap<string, ReferenceState>) {
  const all = [...states.values()];
  const { total, found, missing, retracted } = existenceEventProps(all.map(lektaRow));
  return { total, found, missing, retracted, weak: all.filter((s) => s.kind === "weak").length, notIndexed: all.filter((s) => s.kind === "notIndexed").length, unchecked: all.filter((s) => s.kind === "unchecked" || s.kind === "web").length };
}
