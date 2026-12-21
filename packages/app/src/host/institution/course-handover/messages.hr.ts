/** ARH-D4: the text of the course handover on /ustanova/kolegiji. */
export const handoverMessages = {
  heading: "Prijenos nositeljstva",
  label: "Novi nositelj",
  hint: "Možete odabrati potvrđenog nastavnika iz tima kolegija.",
  placeholder: "Odaberite nastavnika",
  action: "Prenesi nositeljstvo",
  teachersUnavailable: "Popis nastavnika trenutačno nije dostupan, pa se nositeljstvo ne može prenijeti. Osvježite stranicu.",
  none: "U timu kolegija nema drugog potvrđenog nastavnika kojem se nositeljstvo može prenijeti.",
  title: "Prenijeti nositeljstvo kolegija?",
  course: "Kolegij",
  previous: "Dosadašnji nositelj",
  points: {
    ends: "Dosadašnjem nositelju u istom trenutku završava članstvo u kolegiju i u njegovim grupama.",
    mentorships: "Mentorstva dosadašnjeg nositelja ostaju nepromijenjena.",
    noHolder: "Kolegij sada nema nositelja, pa nikome ne završava članstvo.",
    students: "Studenti kolegija dobit će obavijest da se nositelj promijenio.",
    trail: "Prijenos se upisuje u revizijski trag, s vama kao izvršiteljem.",
  },
  cancel: "Odustani",
  close: "Zatvori",
  check: "Provjeri stanje",
  working: "Prijenos je u tijeku…",
  byCode: "Potvrdi kodom",
  done: "Prijenos je proveden. {name} sada je nositelj kolegija {course}.",
  unchanged: "{name} već je nositelj kolegija {course}. Ništa se nije promijenilo.",
  failed: {
    notFound: "Prijenos nije proveden. Kolegij ne postoji ili ne pripada vašoj ustanovi.",
    invalid: "Prijenos nije proveden. Novi nositelj mora biti potvrđeni nastavnik iz tima kolegija i ne možete odabrati sebe.",
    unknown: "Ishod nije poznat. Nije sigurno je li prijenos proveden. Provjerite stanje prije nego što pokušate ponovno.",
  },
  // A 403, by what the second factor still asks of this session (gateOf).
  refused: {
    pass: "Pristup je odbijen. Nositeljstvo može prenijeti samo potvrđeni administrator ustanove.",
    code: "Za prijenos treba potvrda kodom iz aplikacije za dvostruku potvrdu.",
    enrol: "Za prijenos treba dvostruka potvrda. Uključite je u postavkama računa pa pokušajte ponovno.",
    locked: "Dvostruka potvrda privremeno je zaključana. Pokušajte ponovno za nekoliko minuta.",
  },
} as const;
