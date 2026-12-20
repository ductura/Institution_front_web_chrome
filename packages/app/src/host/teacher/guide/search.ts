// NTE-UPU-1: search in the teacher's guide. Pure functions over the guide's own text (see ../../help/guide.ts);
// nothing is read from the server. Matching ignores case and Croatian diacritics, and every word of the query must
// be found in the same section (a section is the unit a teacher scrolls to).
import type { Guide, GuideSection } from "../../help/guide";

export type GuideHit = {
  readonly groupId: string;
  readonly sectionId: string;
  /** The anchor of the section on the page: `<groupId>-<sectionId>`. */
  readonly anchor: string;
  readonly groupTitle: string;
  readonly section: GuideSection;
  /** The first line of the section that holds a query word (the intro when only the title matches). */
  readonly snippet: string;
  readonly score: number;
};

/** Longest query that is searched; a longer one is cut, so a pasted page cannot make the page slow. */
export const MAX_QUERY_LENGTH = 80;

const DIACRITICS: Readonly<Record<string, string>> = { š: "s", č: "c", ć: "c", ž: "z", đ: "d" };

/** Lower case without Croatian diacritics: "Što je NOVO" → "sto je novo". */
export function fold(text: string): string {
  return text.toLowerCase().replace(/[šćčžđ]/gu, (c) => DIACRITICS[c] ?? c).normalize("NFD").replace(/\p{M}/gu, "");
}

/** The words of a query, folded, unique, at most {@link MAX_QUERY_LENGTH} characters of input. */
export function queryWords(query: string): readonly string[] {
  const words = fold(query.slice(0, MAX_QUERY_LENGTH)).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 0);
  return [...new Set(words)];
}

export const guideAnchor = (groupId: string, sectionId: string) => `${groupId}-${sectionId}`;

/**
 * The sections that hold every word of the query, best first: a word in the title counts more than one in the intro,
 * and that more than one in a step. Ties keep reading order. An empty query finds nothing (the page shows the whole guide).
 */
export function searchGuide(guide: Guide, query: string): readonly GuideHit[] {
  const words = queryWords(query);
  if (words.length === 0) return [];
  const hits: (GuideHit & { readonly order: number })[] = [];
  let order = 0;
  for (const group of guide.groups) {
    for (const section of group.sections) {
      order += 1;
      const lines = [section.intro, ...section.steps].map((text) => ({ text, folded: fold(text) }));
      const title = fold(`${group.title} ${section.title}`);
      const everyWord = words.every((w) => title.includes(w) || lines.some((l) => l.folded.includes(w)));
      if (!everyWord) continue;
      let score = 0;
      for (const w of words) {
        if (title.includes(w)) score += 5;
        if (lines[0]!.folded.includes(w)) score += 2;
        score += lines.slice(1).filter((l) => l.folded.includes(w)).length;
      }
      const line = lines.find((l) => words.some((w) => l.folded.includes(w))) ?? lines[0]!;
      hits.push({
        groupId: group.id, sectionId: section.id, anchor: guideAnchor(group.id, section.id),
        groupTitle: group.title, section, snippet: line.text, score, order,
      });
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.order - b.order).map(({ order: _order, ...hit }) => hit);
}
