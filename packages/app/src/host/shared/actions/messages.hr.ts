/** ARH-W1: the shared words for the outcome of an action. English in src/i18n/messages.en.ts (`actionsEn`). */
export const actionsHr = {
  done: "Promjena je spremljena na poslužitelju.",
  unconfirmed: "Nije potvrđeno je li promjena spremljena na poslužitelju. Provjerite stanje prije nego što pokušate ponovno.",
  check: "Provjeri stanje",
  checking: "Provjeravam stanje…",
  checked: "Prikaz je osvježen. Provjerite je li promjena upisana.",
  stale: "Prikaz se nije osvježio. Vidite zadnje učitano stanje.",
  reload: "Osvježi prikaz",
  reloading: "Osvježavam prikaz…",
  reloaded: "Prikaz je osvježen.",
  cancel: "Odustani",
  refused: {
    invalid: "Promjena nije upisana. Provjerite upisane podatke.",
    signedOut: "Promjena nije upisana jer je prijava istekla. Prijavite se ponovno.",
    secondFactor: "Promjena nije upisana. Najprije potvrdite prijavu drugim korakom.",
    denied: "Promjena nije upisana. Nemate pravo na ovu radnju.",
    missing: "Promjena nije upisana. Stavka više ne postoji ili vam nije dostupna.",
    changed: "Promjena nije upisana jer se stanje u međuvremenu promijenilo. Pogledajte novo stanje.",
    tooLarge: "Promjena nije upisana. Sadržaj je prevelik.",
    tooMany: "Promjena nije upisana. Previše je zahtjeva u kratkom vremenu. Pokušajte malo kasnije.",
  },
  // A refusal after an attempt whose answer was lost: first what to do, then what is not known.
  afterUnknown: {
    signedOut: "Prijava je istekla. Prijavite se ponovno. Nije poznato je li promjena spremljena na poslužitelju; nakon prijave provjerite prije ponovnog slanja.",
    secondFactor: "Potvrdite prijavu drugim korakom. Nije poznato je li promjena spremljena na poslužitelju; nakon potvrde provjerite prije ponovnog slanja.",
    denied: "Nemate pravo na ovu radnju. Nije poznato je li promjena prije toga spremljena na poslužitelju; provjerite stanje prije ponovnog slanja.",
    other: "Zahtjev nije prihvaćen. Nije poznato je li promjena prije toga spremljena na poslužitelju; provjerite stanje prije ponovnog slanja.",
  },
};
export type ActionsText = typeof actionsHr;
