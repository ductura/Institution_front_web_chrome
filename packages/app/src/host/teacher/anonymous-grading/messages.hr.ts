/** ANON-OCJENJIVANJE-LOGIKA: what stands where a student's name is left out, and the texts of the switch (ARH-S8c). */
export const anonymousGradingMessages = {
  code: (code: string): string => `Šifra ${code}`,
  title: "Anonimno ocjenjivanje",
  state: {
    off: "Imena studenata su prikazana.",
    hidden: "Imena studenata se ne prikazuju. Uz svaki rad stoji šifra.",
    revealed: "Imena studenata ponovno su prikazana. Anonimno ocjenjivanje više se ne može uključiti.",
  },
  freeText: "Ime može ostati u tekstu koji je student napisao, na primjer na naslovnici ili u komentaru.",
  untilReveal: "Potvrda predaje, prilozi i razgovori otvaraju se kad se prikažu imena studenata.",
  tooLate: "Anonimno ocjenjivanje može se uključiti samo prije prve predaje, a neki je rad već predan.",
  worksStarted: "Studenti su već počeli pisati, a njihovi su radovi dosad bili prikazani uz ime. Radove koje ste već otvorili možda ćete prepoznati.",
  /** Submitted works without a published grade; the server lets the names be shown again at zero. */
  waiting: (count: number): string => `Imena se mogu prikazati kad svi predani radovi imaju objavljenu ocjenu. Bez objavljene ocjene: ${count}.`,
  actions: { enable: "Uključi anonimno ocjenjivanje", disable: "Isključi anonimno ocjenjivanje", reveal: "Prikaži imena", cancel: "Odustani" },
  confirm: {
    enable: [
      "Od uključivanja se imena studenata više ne prikazuju.",
      "Šifre se ne poklapaju s popisom kolegija ni s drugim zadacima.",
    ],
    disable: ["Imena će se vratiti uz sve radove. Isključiti se može samo prije prve predaje."],
    reveal: ["Imena će se vratiti uz sve radove i anonimno ocjenjivanje više se neće moći uključiti."],
  },
  saving: "Sprema se…",
  done: { enable: "Anonimno ocjenjivanje je uključeno.", disable: "Anonimno ocjenjivanje je isključeno.", reveal: "Imena su prikazana." },
  conflict: {
    enable: "Anonimno ocjenjivanje nije uključeno. Može se uključiti samo prije prve predaje, i ne vrijedi za timski rad ni za međusobne recenzije.",
    disable: "Neki je rad već predan, pa se anonimno ocjenjivanje ne može isključiti. Imena se mogu prikazati nakon objave svih ocjena.",
    reveal: "Neki predani rad još nema objavljenu ocjenu. Imena se i dalje ne prikazuju.",
  },
  notHolder: "Ovo može promijeniti samo nositelj kolegija. Ništa nije promijenjeno.",
  unknown: "Poslužitelj nije odgovorio, pa ishod promjene nije poznat. Prikazano je zadnje stanje koje je poslao.",
  unavailable: "Stanje anonimnog ocjenjivanja trenutačno nije dostupno.",
} as const;
