// PODUDARNOST: what can be said of a place from the report alone: how many words are the same, which were replaced,
// what to look at first and the record of a source. Nothing is estimated; each sentence can be checked by reading both.
import type { SimilaritySource } from "../../../../../../src/client/work-similarity";
import { sourceAddress } from "../../../../../../src/client/work-similarity";
import type { Category, Place } from "./model";
import { WORD } from "./settings";

type Range = { readonly start: number; readonly end: number };
type Word = { readonly word: string; readonly same: boolean };

/** The words of a passage, each marked as the same or not. Without ranges the whole passage is the same. */
const marked = (text: string, same: readonly Range[], offset = 0): readonly Word[] => [...text.matchAll(WORD)].map((match) => ({
  word: match[0], same: same.length === 0 || same.some(({ start, end }) => start - offset <= match.index && match.index < end - offset),
}));

/** The changed words: before the first same one, between each two and after the last. */
function between(words: readonly Word[]): readonly string[][] {
  const groups: string[][] = [[]];
  for (const { word, same } of words) if (same) groups.push([]); else groups.at(-1)!.push(word);
  return groups;
}

export type Change = { readonly work: string; readonly source: string };

/**
 * The changes in order; an empty side is a word left out or added. `null` when the same words of the two passages
 * cannot be paired, and then nothing is said about the changes.
 */
export function changes(text: string, place: Place): readonly Change[] | null {
  const excerpt = place.source;
  if (excerpt === null || excerpt.same.length === 0) return null;
  const work = between(marked(text.slice(place.start, place.end), place.same, place.start));
  const source = between(marked(excerpt.text, excerpt.same));
  if (work.length !== source.length) return null;
  const equal = (a: string | undefined, b: string | undefined) => a !== undefined && a.toLowerCase() === b?.toLowerCase();
  return work.flatMap((group, i) => {
    // The comparison passes over one-letter words, so such a word beside a replaced one is not a change.
    const a = [...group], b = [...source[i]!];
    while (equal(a[0], b[0])) { a.shift(); b.shift(); }
    while (equal(a.at(-1), b.at(-1))) { a.pop(); b.pop(); }
    return a.length > 0 || b.length > 0 ? [{ work: a.join(" "), source: b.join(" ") }] : [];
  });
}

/** How many words of the passage in the work are the same, and whether they are known to stand in the same order. */
export function wording(text: string, place: Place): { readonly same: number; readonly total: number; readonly ordered: boolean } {
  const words = marked(text.slice(place.start, place.end), place.same, place.start);
  return { same: words.filter(({ same }) => same).length, total: words.length, ordered: changes(text, place) !== null };
}

const WEIGHT: Record<Category, number> = { uncited: 1, "cited-without-quotes": 0.5, "own-earlier": 0.5, "correctly-cited": 0 };

/** The places to begin with: the longest, those without a citation before others; one part of the work once. */
export function important(places: readonly Place[], limit = 5): readonly Place[] {
  const weight = (place: Place) => place.words * WEIGHT[place.category];
  const chosen: Place[] = [];
  for (const place of places.filter((one) => weight(one) > 0).sort((a, b) => weight(b) - weight(a) || a.start - b.start)) {
    if (chosen.length === limit) break;
    if (!chosen.some((one) => one.start < place.end && place.start < one.end)) chosen.push(place);
  }
  return chosen;
}

/** A record of a public source for the bibliography, only from what is known. `null` for a source without a web address. */
export function sourceRecord({ title, author, year, url }: Pick<SimilaritySource, "title" | "author" | "year" | "url">, today: string): string | null {
  const address = sourceAddress(url);
  if (address === null) return null;
  const host = new URL(address).host;
  const by = author !== null && author !== host ? author : "";
  const name = address.endsWith(title) ? "" : title;
  return [by && `${by}${year === null ? "" : ` (${year})`}`, name, !by && year, `${address} (pristupljeno ${today})`]
    .filter(Boolean).join(". ").replace(/([.?!])\. /g, "$1 ");
}
