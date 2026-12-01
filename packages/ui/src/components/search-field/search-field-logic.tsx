import type { ReactNode } from "react";

/** Lower-cases (Croatian rules) and strips diacritics, so "čas" finds "Cas" and "đak" finds "Dak". Keeps the length of NFC text. */
export function foldDiacritics(text: string): string {
  return text.toLocaleLowerCase("hr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
}

/** True when `text` contains `query`, ignoring case and diacritics; an empty query matches everything. */
export function matchesIgnoringDiacritics(text: string, query: string): boolean {
  return foldDiacritics(text).includes(foldDiacritics(query.trim()));
}

/** Croatian plural form: 1, 21, 31 … take the first form; 2-4 (not 12-14) the second; the rest the third. */
export function hrPlural(count: number, forms: readonly [one: string, few: string, many: string]): string {
  const n = Math.abs(Math.trunc(count));
  if (n % 10 === 1 && n % 100 !== 11) return forms[0];
  if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) return forms[1];
  return forms[2];
}

/** "2 zadatka": the number followed by its Croatian plural form. */
export function hrCount(count: number, forms: readonly [one: string, few: string, many: string]): string {
  return `${count} ${hrPlural(count, forms)}`;
}

/** The text with the first (diacritic-blind) occurrence of the query wrapped in <mark>; the text itself when none. */
export function highlightMatch(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const folded = foldDiacritics(text);
  const foldedQuery = foldDiacritics(q);
  const at = folded.length === text.length ? folded.indexOf(foldedQuery) : -1;
  if (at < 0) return text;
  const end = at + foldedQuery.length;
  return <>{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</>;
}

/** Next active option for ArrowDown (+1) / ArrowUp (-1), wrapping round; -1 without options. */
export function stepActive(active: number, length: number, direction: 1 | -1): number {
  if (length <= 0) return -1;
  if (active < 0) return direction === 1 ? 0 : length - 1;
  return (active + direction + length) % length;
}
