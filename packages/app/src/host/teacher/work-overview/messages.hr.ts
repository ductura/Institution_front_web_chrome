import { countHr } from "../../../../../../src/lib/i18n/hr";
import type { MixKind } from "./session-mix";

/** The words of "Kako je rad nastao". The kinds carry the replay's own names, so a colour and a word mean one thing in both. */
export const overviewMessages = {
  kind: { type: "Upisano", replace: "Izmijenjeno", suggestion: "Prihvaćen prijedlog", paste: "Zalijepljeno", other: "Drugi unos" } satisfies Record<MixKind, string>,
  otherTitle: "Uvoz, AI pomoćnik, vraćena verzija ili unos bez tipkanja",
  removed: "Obrisano",
  howCounted: "Kako se broji",
  /** R-27: observed are the changes and their times; everything counted from them is derived. */
  derived: (rhythm: boolean): string => (rhythm ? "Trajanje, brzina i stanke izvedeni su" : "Trajanje je izvedeno") + " iz vremena zabilježenih promjena.",
  events: { paste: "Zalijepljeno", import: "Uvezeno", assistant: "AI pomoćnik", restore: "Vraćena verzija", review: "Na pregled", submitted: "Predano" },
  chart: "Sesije pisanja",
  table: { open: "Sesije kao tablica", session: "Sesija", day: "Dan", length: "Trajanje", words: "Dodane riječi", unknown: "nije poznato", kinds: "Po vrsti", events: "Zabilježeno" },
  /** How a chart of periods is read; the unit is always said (B, 25. 12. 2026.). */
  chooseGroup: { day: "Stupac je jedan dan. Otvorite ga za njegove sesije.", week: "Stupac je jedan tjedan. Otvorite ga za njegove sesije.", month: "Stupac je jedan mjesec. Otvorite ga za njegove sesije." },
  chartGroup: { day: "Pisanje po danima", week: "Pisanje po tjednima", month: "Pisanje po mjesecima" },
  noSessions: "bez sesija",
  sessionsOfPeriod: (n: number, numbers: string): string => (n === 1 ? `sesija ${numbers}` : `sesije ${numbers}`),
  times: (name: string, n: number): string => (n === 1 ? name : `${name}, ${n} puta`),
  several: "Više događaja, broj kaže koliko",
  cut: "Viši od grafa, broj iznad je njegova veličina",
  periodPicker: {
    previous: "Prethodno razdoblje", next: "Sljedeće razdoblje", number: "Broj sesije", go: "Otvori",
    only: "Samo s umetkom, uvozom ili AI pomoćnikom", none: "U ovom razdoblju nema takve sesije.", unknown: (n: number): string => `Rad ima sesije od 1 do ${n}.`,
  },
  choose: "Stupac je jedna sesija. Odaberite ga za više.",
  heightMinutes: "Visina stupca je trajanje sesije.",
  pause: (n: number): string => `prije toga ${countHr(n, "dan", "dana", "dana")} bez pisanja`,
  pauseLegend: "Broj dana bez pisanja između dviju sesija",
  column: (i: number, n: number): string => `Sesija ${i} od ${n}`,
  words: (n: number): string => countHr(n, "riječ dodana", "riječi dodane", "riječi dodano"),
  restoredWords: "ulazi u dodane riječi",
  more: "Više o sesiji",
  replayAll: "Pokreni",
  replayOne: "Pokreni ovu sesiju",
  pickPeriod: "Odaberi razdoblje",
  pickCancel: "Odustani",
  pickFirst: "Odaberite prvi stupac razdoblja.",
  pickLast: "Odaberite posljednji stupac razdoblja.",
  periodLabel: (first: number, last: number, from: string, to: string): string =>
    first === last ? `Samo sesija ${first}, ${from}` : `Samo sesije ${first}–${last}, ${from === to ? from : `${from} – ${to}`}`,
  wholeAgain: "Cijeli rad",
  wholeWork: "Cijeli rad",
  nothingInPeriod: "U ovom razdoblju nema takvih mjesta.",
  wholeWorkAlso: "U cijelom radu:",
} as const;
