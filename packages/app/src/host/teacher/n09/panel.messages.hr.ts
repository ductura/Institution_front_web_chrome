// The right panel "Tijek pisanja" of the replay (REP-3): tabs, change list, words, sessions, bookmarks. No separator dots.
import { pluralHr } from "@/lib/i18n/hr";

export const panelMessages = {
  tabsLabel: "Prikaz tijeka pisanja",
  tabChanges: "Promjene",
  tabWords: "Riječi",
  tabSessions: "Sesije",
  tabBookmarks: "Oznake",
  tabCount: (label: string, count: number): string => `${label}, ${count}`,

  // Changes
  listLabel: "Zapis promjena po skupinama",
  noChanges: "Nema promjena za prikaz.",
  kindStudio: "Iz Studija",
  kindType: "Utipkavanje",
  kindPaste: "Lijepljenje",
  kindDelete: "Brisanje",
  kindReplace: "Zamjena teksta",
  kindFormat: "Oblikovanje",
  paragraph: (ordinal: number | null): string => (ordinal === null ? "Obrisani odlomak" : `Odlomak ${ordinal}`),
  session: (n: number): string => `Sesija ${n}`,
  /** "Lijepljenje, Odlomak 2, promjena 235": the name of a change entry for a screen reader. */
  entryName: (title: string, where: string, first: number, last: number): string =>
    `${title}, ${where}, ${first === last ? `promjena ${first}` : `promjene ${first} do ${last}`}`,
  range: (first: number, last: number): string => (first === last ? `${first}` : `${first}–${last}`),
  removedMark: "−",
  insertedMark: "+",
  before: "Prije",
  after: "Poslije",
  beforeLabel: "Prikaži stanje prije ove promjene",
  afterLabel: "Prikaži stanje poslije ove promjene",
  repeat: "Ponovi",
  repeatLabel: "Ponovi ovu promjenu",
  showEarlier: "Prikaži ranije promjene",

  // Words
  wordsLead: "Odaberite riječ za skok na njezinu promjenu. Precrtane riječi vode na brisanje, podcrtane su zalijepljene.",
  wordsEmpty: "U ovom radu nema riječi za prikaz.",
  wordKindText: "Dodano",
  wordKindPaste: "Zalijepljeno",
  wordKindDelete: "Uklonjeno",
  wordLabel: (kind: string, word: string, change: number): string => `${kind}: ${word}, promjena ${change}`,
  moreWords: "Prikaži još riječi",
  wholeWork: "Cijeli rad",

  // Sessions
  sessionsEmpty: "Ovaj zapis ne nosi sesije.",
  sessionsLead: "Odaberite naziv za skok na početak sesije, a gumb uz njega za reprodukciju samo te sesije.",
  sessionJump: (n: number, date: string): string => `Sesija ${n}, ${date}`,

  // Bookmarks
  addBookmark: "Dodaj oznaku",
  removeBookmark: "Ukloni oznaku",
  addBookmarkTitle: "Dodaj oznaku (B)",
  bookmarksEmptyTitle: "Označite promjenu",
  bookmarksEmpty: "Vratite se na odabrano mjesto tijekom razgovora o radu. Oznake ostaju samo dok je ova stranica otvorena.",
  bookmarksLead: "Oznake ostaju dostupne samo dok je ova stranica otvorena.",
  bookmarkRow: (n: number, where: string): string => `Promjena ${n}, ${where}`,
  removeBookmarkN: (n: number): string => `Ukloni oznaku ${n}`,
  bookmarkCount: (n: number): string => `${n} ${pluralHr(n, "oznaka", "oznake", "oznaka")}`,
} as const;
