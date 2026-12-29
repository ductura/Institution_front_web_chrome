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
  phases: "Faze promjena u poglavlju",
  phase: (n: number, step: number) => `Faza ${n}, promjena ${step}`,
  grouping: "Fazu čine uzastopne promjene iste vrste u jednoj sesiji. Raspoređene su prema poglavljima završnog rada. Izostavljene su promjene koje se ne mogu pripisati samo ovom poglavlju. Redoslijed ne pokazuje trajanje rada.",
  milestones: "Prekretnice poglavlja",
  meaning: "Romb označava početak faze, a broj njezin redni broj. Ispunjeni romb označava odabranu fazu. Oznake ne govore o važnosti promjena.",
  previousPhases: "Prethodne faze",
  nextPhases: "Sljedeće faze",
  openPhase: "Otvori početak faze",
  last: "Zadnja promjena",
  open: "Otvori u tekstu",
} as const;
