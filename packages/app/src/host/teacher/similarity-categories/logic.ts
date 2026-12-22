// SLICNOST-KATEGORIJE-LOGIKA: teacher view logic for a similarity report by category.
// Pure: no I/O, no clock, no model. The input shape mirrors the server's
// `categorizeSimilarity` result (Institution_server, server/domain/similarity-categories).
// There is no total percentage: the view is a count per category and a list of
// places in the text. A match is a fact about the text, not evidence of authorship.

export const SIMILARITY_CATEGORIES = [
  "correctly-cited",
  "cited-without-quotes",
  "uncited",
  "own-earlier",
] as const;
export type SimilarityCategory = (typeof SIMILARITY_CATEGORIES)[number];

export type SimilarityMatch = {
  readonly segmentRef: string;
  readonly referenceId: string;
  readonly category: SimilarityCategory;
  readonly runWords: number;
  /** UTF-16 offsets in the segment text, end exclusive. */
  readonly start: number;
  readonly end: number;
};

export type SimilarityReport = {
  readonly matches: readonly SimilarityMatch[];
};

export type CategoryGroup = {
  readonly category: SimilarityCategory;
  readonly count: number;
  readonly matches: readonly SimilarityMatch[];
};

/** Where to scroll to in the text: the segment and the range inside it. */
export type JumpTarget = {
  readonly segmentRef: string;
  readonly start: number;
  readonly end: number;
};

const KNOWN = new Set<string>(SIMILARITY_CATEGORIES);

function valid(m: SimilarityMatch): boolean {
  return (
    KNOWN.has(m.category) &&
    m.segmentRef !== "" &&
    Number.isInteger(m.start) &&
    Number.isInteger(m.end) &&
    m.start >= 0 &&
    m.end > m.start
  );
}

function byPlace(a: SimilarityMatch, b: SimilarityMatch): number {
  return (
    a.segmentRef.localeCompare(b.segmentRef) ||
    a.start - b.start ||
    a.end - b.end ||
    a.referenceId.localeCompare(b.referenceId)
  );
}

/**
 * One group per category, always all four in the fixed order of
 * SIMILARITY_CATEGORIES (an empty category is shown as 0, not hidden).
 * Matches inside a group are ordered by place in the text. Malformed
 * matches (unknown category, empty or negative range) are left out.
 */
export function groupByCategory(report: SimilarityReport): readonly CategoryGroup[] {
  const buckets = new Map<SimilarityCategory, SimilarityMatch[]>(
    SIMILARITY_CATEGORIES.map((c) => [c, []]),
  );
  for (const m of report.matches) if (valid(m)) buckets.get(m.category)!.push(m);
  return SIMILARITY_CATEGORIES.map((category) => {
    const matches = [...buckets.get(category)!].sort(byPlace);
    return { category, count: matches.length, matches };
  });
}

/** The jump target of one match; null when the match has no usable place. */
export function jumpTarget(match: SimilarityMatch): JumpTarget | null {
  return valid(match)
    ? { segmentRef: match.segmentRef, start: match.start, end: match.end }
    : null;
}

/**
 * The next or previous match of the group after `current`, wrapping around;
 * null for an empty group. With no `current` the first (or last) is returned.
 */
export function stepMatch(
  group: CategoryGroup,
  current: SimilarityMatch | null,
  direction: 1 | -1,
): SimilarityMatch | null {
  const n = group.matches.length;
  if (n === 0) return null;
  const at = current === null ? -1 : group.matches.indexOf(current);
  if (at === -1) return direction === 1 ? group.matches[0]! : group.matches[n - 1]!;
  return group.matches[(at + direction + n) % n]!;
}
