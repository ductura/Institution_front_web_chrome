// REP-4: the words of the search dialog, the help dialog and the shortcuts, as in the prototype's own dialogs.
export const searchMessages = {
  searchTitle: "Pretraži zapis",
  searchLabel: "Traži riječi u zapisu",
  searchPlaceholder: "Riječ ili dio rečenice",
  searchHint: "Pretražite i izraze koji su poslije obrisani. Rezultati idu do predaje rada.",
  noResults: "Nema rezultata za ovaj izraz.",
  resultsCount: (total: number, shown: number): string => (shown < total ? `Broj rezultata: ${total}, prikazano prvih ${shown}` : `Broj rezultata: ${total}`),
  added: "Dodano",
  removed: "Uklonjeno",
  /** "Odlomak 2, promjena 235, uklonjeno": the paragraph, the change and what the change did to the words, no separator sign. */
  hitWhere: (ordinal: number | null, index: number, removed: boolean): string =>
    `${ordinal === null ? "Obrisani odlomak" : `Odlomak ${ordinal}`}, promjena ${index}, ${removed ? "uklonjeno" : "dodano"}`,
  close: "Zatvori",
  helpTitle: "Pomoć i prečaci",
  helpKeys: "Tipkovnica",
  helpButtonNote: "Kad je odabran gumb, razmaknica aktivira taj gumb.",
  helpNote: "Prečaci ne rade dok pišete u polju za unos.",
} as const;

export type Shortcut = { label: string; keys: readonly string[] };

/** The shortcuts in the order the help lists them; the same keys `keyAction` (model.ts) takes. */
export const SHORTCUTS: readonly Shortcut[] = [
  { label: "Pokreni ili pauziraj", keys: ["Razmak"] },
  { label: "Korak unatrag ili naprijed", keys: ["←", "→"] },
  { label: "Prethodna ili sljedeća oznaka", keys: ["Shift", "←", "→"] },
  { label: "Početak ili kraj", keys: ["Home", "End"] },
  { label: "Reproduciraj od početka", keys: ["R"] },
  { label: "Pretraži zapis", keys: ["/"] },
  { label: "Dodaj ili ukloni oznaku", keys: ["B"] },
  { label: "Samo tekst", keys: ["F"] },
  { label: "Pomoć i prečaci", keys: ["?"] },
  { label: "Prati promjene odlomka", keys: ["Enter"] },
  { label: "Zatvori prikaz", keys: ["Esc"] },
];
