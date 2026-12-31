// PRAZ-33: the date of a timeline entry as a number that sorts in the order of time, years before Christ included.
import { parseHrDate } from "@ductura/ui";

// Nominative and genitive: "ožujak 1918." and "5. ožujka 1918.".
const MONTHS = [
  ["siječanj", "siječnja"], ["veljača", "veljače"], ["ožujak", "ožujka"], ["travanj", "travnja"], ["svibanj", "svibnja"], ["lipanj", "lipnja"],
  ["srpanj", "srpnja"], ["kolovoz", "kolovoza"], ["rujan", "rujna"], ["listopad", "listopada"], ["studeni", "studenoga", "studenog"], ["prosinac", "prosinca"],
];
const ERA = /\s*(pr\.\s*kr\.|pr\.\s*n\.\s*e\.|po\.?\s*kr\.|n\.\s*e\.)$/u;
const CENTURY = /^(\d{1,2})\.\s*(?:st\.|stoljeće|stoljeća)$/u;
const WRITTEN = /^(?:(?:(\d{1,2})\.\s*)?(\p{L}+|\d{1,2}\.)\s*)?(\d{1,6})\.?$/u;

/** One point in time: year × 10000 + month × 100 + day, the year below zero before Christ. */
function point(text: string, before: boolean, era: boolean): number | null {
  const century = CENTURY.exec(text);
  if (century) {
    const n = Number(century[1]);
    return (before ? -n * 100 : (n - 1) * 100 + 1) * 10000;
  }
  const match = WRITTEN.exec(text);
  if (!match) return null;
  const [, day, name, year] = match;
  let month = 0;
  if (name) {
    month = name.endsWith(".") ? Number(name.slice(0, -1)) : MONTHS.findIndex((forms) => forms.includes(name)) + 1;
    if (month < 1 || month > 12) return null;
    // "2.1." is a number in a list, not February of year 1: a month in figures without a day needs a year that reads as one.
    if (day === undefined && name.endsWith(".") && year!.length < 3 && !era) return null;
  }
  // Day, month and year in figures were already read above, unless the date is before Christ: what is left is not a date.
  if (day !== undefined && ((name!.endsWith(".") && !before) || Number(day) < 1 || Number(day) > 31)) return null;
  return (before ? -Number(year) : Number(year)) * 10000 + month * 100 + Number(day ?? 0);
}

/** A date as a student writes it in a timeline; a span sorts by where it starts. Null when it is not a date. */
export function timelineDate(cell: string): number | null {
  const iso = parseHrDate(cell);
  if (iso !== null) return Number(iso.replaceAll("-", ""));
  const parts = cell.trim().toLocaleLowerCase("hr").replace(/^(?:oko|c\.|ca\.)\s+/u, "").split(/\s*[–—-]\s*/u);
  if (parts.length > 2) return null;
  // "264.–146. pr. Kr.": the era written once, after the end, holds for both ends.
  const eras = parts.map((part) => ERA.exec(part)?.[1]);
  const before = (eras[0] ?? eras[1])?.startsWith("pr") ?? false;
  const era = eras.some(Boolean);
  const points = parts.map((part) => point(part.replace(ERA, ""), before, era));
  return points.includes(null) ? null : points[0]!;
}
