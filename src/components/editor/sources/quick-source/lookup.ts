import type { SourceDraft } from "@ductura/ui";

import { parseIdentifier, type Identifier } from "./identifier";

/** What the server's source lookup answers, as the client sees it. */
export type LookupAnswer = { status: "found"; draft: SourceDraft } | { status: "not_found" };
/** The client call of the lookup (the server source lookup); it rejects when the call fails. */
export type SourceLookup = (identifier: Identifier) => Promise<LookupAnswer>;

/** One result of the free-text search: a draft of the source form and its DOI when the catalogue has one. */
export type SearchHit = { draft: SourceDraft; doi?: string };
/** The client call of the free-text search (`sources.search.post`); it rejects with the errors below. */
export type SourceSearch = (query: string) => Promise<SearchHit[]>;

/** An entry read on the device, without a request: a whole reference, or only the address of a page. */
export type LocalRead = { kind: "reference" | "page"; draft: SourceDraft };
export type ReadLocally = (input: string) => Promise<LocalRead | null>;

export type LookupOutcome =
  | { state: "found"; draft: SourceDraft }
  /** Several results of a title search: the student picks one (prototype sources2.js `s2Hits`). */
  | { state: "results"; hits: SearchHit[] }
  | { state: "invalid" | "not_found" | "unavailable" | "offline" | "failed" | "limited" };

/** How long the student must stop typing before the entry is looked up without the button. */
export const AUTO_PAUSE_MS = 700;

/**
 * Whether an entry is looked up by itself: a whole DOI or ISBN, a page's address, or a title of two words or more
 * (one word is still being typed, and it would find anything).
 */
export function readyByItself(input: string): boolean {
  const text = input.trim();
  return parseIdentifier(text) !== null || /^https?:\/\/\S+\.\S+$/iu.test(text) || (text.length >= 8 && /\p{L}\s+[\p{L}\p{N}]{2,}/u.test(text));
}

export const SEARCH_MIN = 3;
export const SEARCH_MAX = 300;

/** Thrown by a search the server limits (429): ask to try again shortly. */
export class LookupLimited extends Error {}

/** Thrown by a lookup whose route is missing or whose server cannot answer now (503, timeout). */
export class LookupUnavailable extends Error {}
/** Thrown when the server refuses the identifier (422): the same message as a badly typed one. */
export class LookupInvalid extends Error {}
/** Thrown when the request does not reach the server: there is no network. */
export class LookupOffline extends Error {}

/** The lookup until the server route exists: a clear "unavailable" state, no request is made. */
export const unavailableLookup: SourceLookup = () => Promise.reject(new LookupUnavailable("source-lookup route missing"));

/** The browser knows it has no network: nothing is sent, the student is told why. */
function knownOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export async function lookupSource(input: string, lookup: SourceLookup = unavailableLookup, search?: SourceSearch): Promise<LookupOutcome> {
  const identifier = parseIdentifier(input);
  const query = input.trim().replace(/\s+/g, " ");
  const byTitle = !identifier && search !== undefined && query.length >= SEARCH_MIN && query.length <= SEARCH_MAX;
  if (!identifier && !byTitle) return { state: "invalid" };
  if (knownOffline()) return { state: "offline" };
  try {
    if (byTitle) {
      const hits = await search(query);
      if (hits.length === 0) return { state: "not_found" };
      return hits.length === 1 ? { state: "found", draft: (hits[0] as SearchHit).draft } : { state: "results", hits };
    }
    const answer = await lookup(identifier as Identifier);
    return answer.status === "found" ? { state: "found", draft: answer.draft } : { state: "not_found" };
  } catch (error) {
    if (error instanceof LookupLimited) return { state: "limited" };
    if (error instanceof LookupUnavailable) return { state: "unavailable" };
    if (error instanceof LookupInvalid) return { state: "invalid" };
    if (error instanceof LookupOffline) return { state: "offline" };
    return { state: "failed" };
  }
}
