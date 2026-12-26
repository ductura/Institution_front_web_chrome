// PODUDARNOST: what the report page shows, computed from the report alone. Pure: no I/O and no clock.
// The share always is the server's number; a filter changes only what is marked, never the share.
import type { SimilarityExclusion, SimilarityMatch, SimilarityReport, SimilaritySource } from "../../../../../../src/client/work-similarity";

export const CATEGORIES = ["uncited", "cited-without-quotes", "own-earlier", "correctly-cited"] as const;
export type Category = (typeof CATEGORIES)[number];

export type Filter = {
  /** null: every kind. */
  readonly category: Category | null;
  /** null: every source. */
  readonly sourceId: string | null;
  /** The shortest match shown, in words. */
  readonly minWords: number;
};
export const EVERYTHING: Filter = { category: null, sourceId: null, minWords: 0 };

export type Place = SimilarityMatch & {
  /** Position in the report, the stable name of the place. */
  readonly index: number;
  /** The number of its source, as in the list of sources. */
  readonly number: number;
};
export type NumberedSource = SimilaritySource & {
  readonly number: number;
  readonly places: number;
  /** Its part of the share, in percent of the compared words. */
  readonly percent: number;
};

const isPlace = (match: SimilarityMatch, length: number) =>
  Number.isInteger(match.start) && match.start >= 0 && match.end > match.start && match.end <= length;

/** Sources by their part in the share, the largest first; a place of an unknown source is left out. */
export function numbered(report: SimilarityReport): { readonly sources: readonly NumberedSource[]; readonly places: readonly Place[] } {
  const matches = report.matches.filter((match) => isPlace(match, report.text.length));
  const sources = [...report.sources]
    .map((source) => ({ source, places: matches.filter((match) => match.sourceId === source.id).length }))
    .sort((a, b) => b.source.words - a.source.words || b.places - a.places || a.source.title.localeCompare(b.source.title, "hr"))
    .map(({ source, places }, index) => ({
      ...source, number: index + 1, places,
      percent: report.countedWords > 0 ? Math.round((1000 * source.words) / report.countedWords) / 10 : 0,
    }));
  const numberOf = new Map(sources.map(({ id, number }) => [id, number]));
  const places = matches
    .flatMap((match, index) => {
      const number = numberOf.get(match.sourceId);
      return number === undefined ? [] : [{ ...match, index, number }];
    })
    .sort((a, b) => a.start - b.start || b.end - a.end || a.index - b.index);
  return { sources, places };
}

export const NONE: ReadonlySet<string> = new Set();
/** The sources that are out of the share now; a restored one counts again. */
export const excludedNow = (exclusions: readonly SimilarityExclusion[]): ReadonlySet<string> =>
  new Set(exclusions.filter(({ restoration }) => restoration === null).map(({ source }) => source.id));

/** The places to mark. Those of an excluded source are marked only when that source is chosen. */
export const shown = (places: readonly Place[], filter: Filter, excluded: ReadonlySet<string> = NONE): readonly Place[] =>
  places.filter((place) =>
    (filter.sourceId !== null || !excluded.has(place.sourceId))
    && (filter.category === null || place.category === filter.category)
    && (filter.sourceId === null || place.sourceId === filter.sourceId)
    && place.words >= filter.minWords);

/** The place before or after `current`, around the ends; the first or the last when nothing is chosen. */
export function step(places: readonly Place[], current: number | null, by: 1 | -1): Place | null {
  if (places.length === 0) return null;
  const at = places.findIndex(({ index }) => index === current);
  if (at < 0) return places[by === 1 ? 0 : places.length - 1]!;
  return places[(at + by + places.length) % places.length]!;
}

export type Piece = {
  readonly text: string;
  /** The place this piece belongs to; of overlapping ones the chosen, else the longest. */
  readonly place: Place | null;
  /** The piece opens its place: the number of the source stands before it. */
  readonly first: boolean;
  /** Whether these words are the same in the source; a changed word inside a place is not. */
  readonly same: boolean;
  readonly notCompared: boolean;
};

const covers = (range: { readonly start: number; readonly end: number }, at: number) => range.start <= at && at < range.end;

/** The text in paragraphs, each cut where a place, the same words or a part that was not compared begins or ends. */
export function paragraphs(report: SimilarityReport, places: readonly Place[], chosen: number | null): readonly (readonly Piece[])[] {
  const { text, notCompared } = report;
  const cuts = new Set<number>();
  for (const place of places) {
    cuts.add(place.start).add(place.end);
    for (const { start, end } of place.same) cuts.add(start).add(end);
  }
  for (const { start, end } of notCompared) cuts.add(start).add(end);
  const inner = [...cuts].filter((at) => at > 0 && at < text.length).sort((a, b) => a - b);
  const opened = new Set<number>();
  const result: Piece[][] = [];
  let from = 0;
  let next = 0;
  for (const line of text.split("\n")) {
    const end = from + line.length;
    const pieces: Piece[] = [];
    let start = from;
    while (start < end) {
      while (next < inner.length && inner[next]! <= start) next += 1;
      const stop = Math.min(end, inner[next] ?? end);
      const here = places.filter((place) => covers(place, start));
      const place = here.find(({ index }) => index === chosen)
        ?? here.reduce<Place | null>((best, one) => (best === null || one.end - one.start > best.end - best.start ? one : best), null);
      const first = place !== null && !opened.has(place.index);
      if (place !== null) opened.add(place.index);
      pieces.push({
        text: text.slice(start, stop), place, first,
        same: place !== null && (place.same.length === 0 || place.same.some((range) => covers(range, start))),
        notCompared: notCompared.some((range) => covers(range, start)),
      });
      start = stop;
    }
    if (pieces.length > 0) result.push(pieces);
    from = end + 1;
  }
  return result;
}

export type Part = { readonly text: string; readonly same: boolean };

/** A passage cut into the words that are the same and those that are not. */
export function parts(text: string, same: readonly { readonly start: number; readonly end: number }[], offset = 0): readonly Part[] {
  const result: Part[] = [];
  let at = 0;
  for (const range of [...same].sort((a, b) => a.start - b.start)) {
    const start = Math.max(at, Math.min(text.length, range.start - offset));
    const end = Math.max(start, Math.min(text.length, range.end - offset));
    if (start > at) result.push({ text: text.slice(at, start), same: false });
    if (end > start) result.push({ text: text.slice(start, end), same: true });
    at = end;
  }
  if (at < text.length) result.push({ text: text.slice(at), same: false });
  return result;
}
