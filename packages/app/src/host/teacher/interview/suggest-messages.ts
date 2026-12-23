// "Predloži pitanja za razgovor" (PROC-RAZGOVOR-WEB), Croatian. A suggestion is marked as made by the Assistant
// and as unreliable; nothing here speaks of points, grades, rank, authorship or the origin of a text (C-9, C-33).
export const interviewSuggestHr = {
  title: "Prijedlog pitanja",
  suggest: "Predloži pitanja za razgovor",
  suggesting: "Tražim prijedloge…",
  intro: "Asistent (AI) može predložiti pitanja za kratki razgovor o argumentima, izvorima i metodi rada. Prijedlog se ne sprema dok ga ne spremite.",
  tag: "Prijedlog Asistenta (AI)",
  unreliable: "Prijedlog je nepouzdan: pitanja mogu biti netočna ili nevažna za rad. Pročitajte ih i po potrebi uredite prije spremanja.",
  truncated: "Rad je dug, pa je prijedlog napravljen prema njegovu početku.",
  revision: (n: number): string => `Prijedlog je napravljen prema predanoj verziji ${n}.`,
  itemLabel: (n: number): string => `Prijedlog ${n}`,
  save: "Spremi pitanje",
  discard: "Odbaci prijedlog",
  discardAll: "Odbaci sve prijedloge",
  empty: "Napišite pitanje prije spremanja.",
  tooLong: "Pitanje je predugo. Skratite ga.",
  none: "Nema prijedloga.",
  saved: "Pitanje je spremljeno na poslužitelju.",
  conflict: "Prijedlog sada nije moguć: rad nije predan ili je dosegnuto ograničenje ustanove.",
  rejected: "Poslužitelj nije prihvatio zahtjev.",
  notFound: "Rad nije pronađen.",
  failed: "Prijedlog trenutačno nije dostupan. Pokušajte ponovno ili dodajte pitanje sami.",
  saveFailed: "Pitanje nije spremljeno na poslužitelju. Pokušajte ponovno.",
  saveUnconfirmed: "Nije potvrđeno je li pitanje spremljeno na poslužitelju. Provjerite popis pitanja prije nego što pokušate ponovno.",
} as const;
export type InterviewSuggestMessages = {
  readonly [K in keyof typeof interviewSuggestHr]: (typeof interviewSuggestHr)[K] extends (...a: infer A) => string ? (...a: A) => string : string;
};
