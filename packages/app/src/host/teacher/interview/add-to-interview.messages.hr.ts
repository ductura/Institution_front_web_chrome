/** OC-54: the words of „Dodaj u razgovor” beside a marked passage of the work. */
export const addToInterviewHr = {
  add: "Dodaj u razgovor",
  place: (n: number): string => `Odlomak ${n}. Pitanje vidi i student kad dobije poziv na razgovor.`,
  question: "Pitanje o ovom odlomku",
  save: "Spremi pitanje",
  cancel: "Odustani",
  added: "Dodano među pitanja za razgovor.",
  open: "Priprema razgovora",
} as const;
