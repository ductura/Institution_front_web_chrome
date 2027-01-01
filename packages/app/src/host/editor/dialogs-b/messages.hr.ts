export const dialogsBHr = {
  stats: {
    title: "Statistika rada",
    headline: (words: string) => `${words} riječi`,
    summary: (characters: string, minutes: number, pages: number) => `${characters} znakova s razmacima u glavnom tekstu, oko ${minutes} min čitanja, oko ${pages} str.`,
    fraction: "manje od 0,01",
    units: (compact: string, cards: string, sheets: string) =>
      `Znakovi bez razmaka: ${compact}. Kartice (1.800 znakova s razmacima): ${cards}. Autorski arci (30.000 znakova s razmacima): ${sheets}.`,
    note: "Procjena opsega obuhvaća glavni tekst i bilješke. Naslovi i izdvojena literatura su izuzeti. Točan prijelom provjeri u Wordu.",
    chapterWords: (words: string) => `${words} riječi`,
    before: "Prije prvog naslova",
    unnamed: "Bez naslova",
    rules: "Zahtjevi rada",
  },
  timer: {
    title: "Vrijeme za pisanje",
    minutes: "Trajanje u minutama",
    hidePanels: "Sakrij panele za pisanje",
    start: "Pokreni",
    stop: "Zaustavi",
    done: "Vrijeme je za predah.",
    chip: "Preostalo vrijeme pisanja",
    dismiss: "Zatvori",
  },
  notes: {
    title: "Moje bilješke",
    note: "Bilješke su privatne u studentskom prikazu. Ne ulaze u izvoz.",
    whole: "Cijeli rad",
    chapter: "Uz poglavlje",
    save: "Spremi",
    cancel: "Odustani",
  },
} as const;
