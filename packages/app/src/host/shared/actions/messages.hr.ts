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
};
export type ActionsText = typeof actionsHr;
