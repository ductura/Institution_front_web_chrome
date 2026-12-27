// PODUDARNOST: the settings of the report: what counts into the share, how long a match and how large a source must be.
// Computed from the report alone; nothing is saved or sent. With the default settings the share is the server's.
import type { AssignmentSettings, AssignmentSettingsInput, SimilarityReport } from "../../../../../../src/client/work-similarity";
import { CATEGORIES, NONE, type Category, type NumberedSource, type Place } from "./model";

export type SourceKind = "paper" | "web";
export type Settings = {
  readonly categories: readonly Category[];
  /** The shortest match, in words. The default is the server's own limit, so it leaves nothing out. */
  readonly minWords: number;
  /** A source with a smaller part of the work, in percent, is left out. */
  readonly minSource: number;
  readonly without: readonly SourceKind[];
};
export const MIN_WORDS = [8, 10, 15, 20, 30] as const;
export const MIN_SOURCE = [0, 0.5, 1, 2, 5] as const;
export const DEFAULT: Settings = { categories: CATEGORIES.filter((c) => c !== "correctly-cited"), minWords: MIN_WORDS[0], minSource: 0, without: [] };
export const PRESETS = {
  default: DEFAULT,
  longer: { ...DEFAULT, minWords: 15, minSource: 1 },
  citations: { ...DEFAULT, categories: CATEGORIES },
} satisfies Record<string, Settings>;

const sameSet = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((one) => b.includes(one));
export const sameSettings = (a: Settings, b: Settings) =>
  a.minWords === b.minWords && a.minSource === b.minSource && sameSet(a.categories, b.categories) && sameSet(a.without, b.without);
export const toggled = <T>(list: readonly T[], one: T): readonly T[] => (list.includes(one) ? list.filter((other) => other !== one) : [...list, one]);

/** What the teacher set for the assignment; the default when nothing was set. */
export const fromAssignment = (set: AssignmentSettings | null): Settings => set === null ? DEFAULT
  : { categories: set.categories, minWords: set.minWords, minSource: set.minSource, without: set.without === null ? [] : [set.without] };
/** For the server, or null when the choice cannot be saved: nothing would count, or no source would be looked at. */
export function toAssignment({ categories, minWords, minSource, without }: Settings): AssignmentSettingsInput | null {
  const words = MIN_WORDS.find((n) => n === minWords), source = MIN_SOURCE.find((n) => n === minSource);
  if (categories.length === 0 || without.length > 1 || words === undefined || source === undefined) return null;
  return { own: !sameSettings({ categories, minWords, minSource, without }, DEFAULT), categories: [...categories], minWords: words, minSource: source, without: without[0] ?? null };
}

const PAPERS = /(?:^|\.)(?:doi\.org|hrcak\.srce\.hr|dabar\.srce\.hr|openalex\.org|arxiv\.org|europepmc\.org|ncbi\.nlm\.nih\.gov|core\.ac\.uk|hal\.science|zenodo\.org)$|^(?:repozitorij|repository|zir|eprints|bib)\./;
/** Scholarly works apart from ordinary web pages, by the host. A source without a web address is neither. */
export function sourceKind(url: string | null): SourceKind | null {
  try {
    const { protocol, host } = new URL(url ?? "");
    return protocol === "http:" || protocol === "https:" ? (PAPERS.test(host) ? "paper" : "web") : null;
  } catch {
    return null;
  }
}

/** The words, as the server counts them (server/http/work-similarity/share.ts). */
export const WORD = /[\p{L}\p{N}\p{M}\p{Cf}]+/gu;
/** As the server rounds: one decimal, a small share is not 0 and a share below the whole is not 100. */
function percentOf(part: number, whole: number): number {
  if (part === 0 || whole === 0) return 0;
  const percent = Math.round((1000 * part) / whole) / 10;
  return percent === 0 ? 0.1 : percent === 100 && part < whole ? 99.9 : percent;
}

export type Result = {
  /** The places the settings keep, of every category; the unchecked ones stay marked and do not count. */
  readonly places: readonly Place[];
  readonly percent: number;
  readonly matchedWords: number;
  /** The sources with their part under these settings and only those that still have a place. */
  readonly sources: readonly NumberedSource[];
};

/** Prepares the report once; the answer is asked for every setting whose share is shown. */
export function calculator(
  report: SimilarityReport, sources: readonly NumberedSource[], places: readonly Place[],
  share: { readonly percent: number; readonly matchedWords: number }, excluded: ReadonlySet<string> = NONE,
): (settings: Settings) => Result {
  const starts = [...report.text.matchAll(WORD)].map((match) => match.index)
    .filter((at) => !report.notCompared.some(({ start, end }) => start <= at && at < end));
  const firstFrom = (at: number) => {
    let low = 0, high = starts.length;
    while (low < high) { const middle = (low + high) >> 1; if (starts[middle]! < at) low = middle + 1; else high = middle; }
    return low;
  };
  const wordsOf = new Map(places.map((place) => [place.index, (place.same.length > 0 ? place.same : [place]).flatMap(({ start, end }) => {
    const found: number[] = [];
    for (let i = firstFrom(start); i < starts.length && starts[i]! < end; i += 1) found.push(i);
    return found;
  })]));
  const kinds = new Map(sources.map(({ id, url }) => [id, sourceKind(url)]));
  const union = (list: readonly Place[]) => new Set(list.flatMap(({ index }) => wordsOf.get(index)!));
  const kept = (settings: Settings) => {
    const long = places.filter((place) => (settings.minWords <= DEFAULT.minWords || place.words >= settings.minWords)
      && !settings.without.includes(kinds.get(place.sourceId)!));
    if (settings.minSource <= 0) return long;
    const small = new Set(sources.filter(({ id }) => !excluded.has(id)
      && (100 * union(long.filter((place) => place.sourceId === id)).size) / report.countedWords < settings.minSource).map(({ id }) => id));
    return long.filter((place) => !small.has(place.sourceId));
  };
  const counting = (list: readonly Place[], settings: Settings) =>
    list.filter((place) => !excluded.has(place.sourceId) && settings.categories.includes(place.category));
  const usual = union(counting(places, DEFAULT));

  return (settings) => {
    if (sameSettings(settings, DEFAULT)) return { places, ...share, sources };
    const here = kept(settings);
    const counted = counting(here, settings);
    const words = union(counted);
    // The same words as by default are the same share: the server's number, not a second computation of it.
    const unchanged = words.size === usual.size && [...words].every((word) => usual.has(word));
    const matchedWords = unchanged ? share.matchedWords : words.size;
    // A word belongs to the first source of the list that has it, as in the parts the server gives.
    const taken = new Set<number>();
    const parts = sources.flatMap((source) => {
      const own = here.filter(({ sourceId }) => sourceId === source.id);
      if (own.length === 0) return [];
      let found = 0;
      for (const word of union(counted.filter(({ sourceId }) => sourceId === source.id))) if (!taken.has(word)) { taken.add(word); found += 1; }
      return [{ ...source, places: own.length, words: found, percent: percentOf(found, report.countedWords) }];
    });
    return { places: here, percent: unchanged ? share.percent : percentOf(matchedWords, report.countedWords), matchedWords, sources: parts };
  };
}
