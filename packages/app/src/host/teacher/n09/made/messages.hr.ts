import { countHr } from "@/lib/i18n/hr";

/** The words of the columns and the chapters on the page of the replay; the kinds and the marks have theirs in the overview. */
export const madeMessages = {
  compareTwo: "Usporedi dvije", find: "Nađi riječ u zapisu", search: "Pretraži zapis",
  title: "Kako je rad nastao",
  days: (n: number): string => countHr(n, "dan", "dana", "dana"),
  sessions: (n: number): string => countHr(n, "sesija", "sesije", "sesija"),
  changes: (n: number): string => countHr(n, "promjena", "promjene", "promjena"),
  chapters: "Poglavlja po sesijama",
  session: (number: string | number): string => `Sesija ${number}`,
  playSession: "Reproduciraj sesiju",
  playChapter: "Reproduciraj poglavlje",
  previous: "Prethodna sesija",
  next: "Sljedeća sesija",
  /** The name of a cell: the chapter, the session or the period, and what was done there. */
  previousShort: "Prethodna", nextShort: "Sljedeća",
  explore: "Istraži promjene", hideChanges: "Sakrij promjene",
  tabs: "Što je sesija donijela", text: "Tekst", list: "Promjene", removed: "Izbrisano", pasted: "Umetci",
  sheet: (number: number): string => `Tekst sesije ${number}`,
  paragraph: "Otvori odlomak u reprodukciji",
  play: "Pusti sesiju ovdje", pause: "Zaustavi", speed: "Brzina puštanja", position: "Mjesto u sesiji",
  start: "Početak sesije",
  changeOf: (n: number, total: number): string => `Promjena ${n} od ${total}`,
  openHere: "Otvori u reprodukciji",
  openChange: (title: string, change: number): string => `Otvori u reprodukciji: ${title}, promjena ${change}`,
  sourceHistory: "Dodavanje i uklanjanje izvora",
  sourceScope: "Prikazane su zabilježene promjene popisa izvora. Broj u stupcu označava različite izvore dodane u tom razdoblju. Redni broj izvora u ovom pregledu prati prvo pojavljivanje među promjenama.",
  sourceAction: (number: number, added: boolean, index: number) => `Izvor ${number} · ${added ? "dodan" : "uklonjen"} · promjena ${index}`,
  none: "U ovoj sesiji nema promjena.", noneRemoved: "U ovoj sesiji ništa nije izbrisano.", nonePasted: "U ovoj sesiji nema umetaka.", noText: "U ovoj sesiji tekst nije mijenjan.",
  more: (n: number): string => `Prikaži još ${n}`,
  cell: (chapter: string, column: string, what: string): string => `${chapter}, ${column}: ${what}`,
} as const;
