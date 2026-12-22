import { pluralHr } from "../../../../../../src/lib/i18n/hr";

export const dialogsBHr = {
  stats: {
    title: "Statistika rada",
    headline: (words: string) => `${words} riječi`,
    summary: (characters: string, minutes: number, pages: number) => `${characters} znakova u glavnom tekstu, oko ${minutes} min čitanja, oko ${pages} str.`,
    note: "Procjena opsega obuhvaća glavni tekst i bilješke. Naslovi i izdvojena literatura su izuzeti. Točan prijelom provjeri u Wordu.",
    chapterWords: (words: string) => `${words} riječi`,
    selected: (words: string, n: number) => `Označeno: ${words} ${pluralHr(n, "riječ", "riječi", "riječi")}`,
    unnamed: "Bez naslova",
    rules: "Zahtjevi rada",
    close: "Zatvori",
  },
  timer: {
    title: "Vrijeme za pisanje",
    minutes: "Trajanje u minutama",
    hidePanels: "Sakrij panele za pisanje",
    start: "Pokreni",
    stop: "Zaustavi",
    done: "Vrijeme je za predah.",
    chip: "Preostalo vrijeme pisanja",
  },
  notes: {
    title: "Moje bilješke",
    note: "Bilješke su privatne u studentskom prikazu. Ne ulaze u izvoz.",
    whole: "Cijeli rad",
    chapter: "Uz poglavlje",
    save: "Spremi",
    close: "Zatvori",
  },
} as const;
