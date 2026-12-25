import { countHr } from "@/lib/i18n/hr";

/** The words of the columns and the chapters on the page of the replay; the kinds and the marks have theirs in the overview. */
export const madeMessages = {
  title: "Kako je rad nastao",
  days: (n: number): string => countHr(n, "dan", "dana", "dana"),
  sessions: (n: number): string => countHr(n, "sesija", "sesije", "sesija"),
  changes: (n: number): string => countHr(n, "promjena", "promjene", "promjena"),
  chapters: "Poglavlja po sesijama",
  session: (number: string): string => `Sesija ${number}`,
  playSession: "Reproduciraj sesiju",
  playChapter: "Reproduciraj poglavlje",
  previous: "Prethodna sesija",
  next: "Sljedeća sesija",
  /** The name of a cell: the chapter, the session or the period, and what was done there. */
  cell: (chapter: string, column: string, what: string): string => `${chapter}, ${column}: ${what}`,
} as const;
