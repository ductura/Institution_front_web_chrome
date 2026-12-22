// NF-N-OBRAZ-WEB: texts of "Objavi pripremljeno" and of the publication state on the submissions page.
export const objavaMessages = {
  barLabel: "Objava pripremljenog studentima",
  publish: "Objavi pripremljeno",
  stateLabel: "Objava",
  /** The server has no read route for the state of a publication: only what this page sent and the server confirmed is shown. */
  stateUnknown: "Stanje objave nije dostupno na ovoj stranici",
  published: (date: string) => `Objavljeno ${date}`,
  publishedNoDate: "Objavljeno",
  dialogTitle: "Objavi pripremljeno studentima",
  consequence: "Studenti dobivaju razine koje ste pripremili u pregledu svog rada. Privatne bilješke se ne objavljuju. Objava se ne može povući; ispravak se objavljuje kao nova objava.",
  listHeading: (n: number) => (n === 1 ? "Objava za 1 rad:" : `Objava za ${n} rada:`),
  noWork: (n: number) => (n === 1 ? "1 odabrani student nema rad i preskače se." : `${n} odabranih studenata nema rad i preskače se.`),
  nothingToSend: "Među odabranima nema radova za objavu.",
  send: "Objavi",
  sending: "Objava je u tijeku.",
  cancel: "Odustani",
  close: "Zatvori",
  resultHeading: "Ishod objave",
  summary: (n: number) => (n === 1 ? "Objavljen je 1 rad." : `Objavljeno je radova: ${n}.`),
  line: (name: string, date: string | null) => (date === null ? `${name}: objavljeno` : `${name}: objavljeno ${date}`),
  tooMany: (max: number) => `Odabrano je previše radova. Najviše ${max} odjednom.`,
  failed: {
    not_found: "Objava više nije dostupna za ovaj zadatak.",
    invalid: "Poslužitelj je odbio objavu. Provjerite da su razine označene u pregledu svakog rada.",
    conflict: "Kriteriji su u međuvremenu izmijenjeni. Ponovno učitajte stranicu.",
    unknown: "Objava nije potvrđena na poslužitelju; možda nije provedena. Pokušajte ponovno.",
    not_sent: "Objava nije provedena. Pokušajte ponovno malo kasnije.",
    signedOut: "Prijava je istekla. Prijavite se ponovno.",
  },
  /** Follows a refusal of a repeated attempt: the refusal says nothing about the one before it. */
  earlierUnknown: "Nije poznato je li prethodna objava provedena.",
} as const;
