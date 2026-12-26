import { countHr } from "@/lib/i18n/hr";

/** "3", "3 i 8", "3, 5 i 8". */
const listed = (numbers: readonly number[]): string =>
  numbers.length < 2 ? numbers.join("") : `${numbers.slice(0, -1).join(", ")} i ${numbers.at(-1)}`;

export const chapterMessages = {
  beforeFirst: "Prije prvog poglavlja",
  gone: "Obrisana poglavlja",
  sessions: (n: number): string => countHr(n, "sesija", "sesije", "sesija"),
  changes: (n: number): string => countHr(n, "promjena", "promjene", "promjena"),
  untouched: "nema zabilježenih promjena",
  kept: (percent: number): string => `ostalo ${percent} %`,
  begunBefore: (chapter: string): string => `Započeto prije dijela „${chapter}”, koji u radu stoji ispred njega.`,
  inSessions: (numbers: readonly number[]): string => (numbers.length === 1 ? `Nastalo u sesiji ${listed(numbers)}.` : `Nastajalo u sesijama ${listed(numbers)}.`),
  last: "Zadnja promjena",
  open: "Otvori u tekstu",
} as const;
