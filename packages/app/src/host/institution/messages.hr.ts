export const messagesHr = {
  overview: "Pregled ustanove trenutačno nije dostupan.",
  users: "Popis korisnika i uloga trenutačno nije dostupan.",
  courses: "Popis kolegija i akademskih godina trenutačno nije dostupan.",
  rules: "Prikaz pravila fakulteta trenutačno nije dostupan.",
} as const;

/** LOK-WEB-8: the text of the three screens that the shared catalogue has no key for. */
export const institutionHostMessages = {
  loading: "Učitavanje…",
  /** Daniel 9. 12.: a course's team, groups and their tools under one disclosure of its compact card. */
  courseMore: "Tim i grupe",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  denied: "Ovaj prikaz namijenjen je administratorima ustanove.",
  coursesNote: "Kolegiji najnovije akademske godine ({year}).",
  studentsNote: "Upisi u kolegije najnovije akademske godine; student upisan u dva kolegija broji se dvaput.",
  noYear: "Ustanova još nema akademskih godina.",
  yearPick: "Akademska godina",

  student: {
    heading: "Uklanjanje i povratak studenta",
    teacherOnly: "Uklanjanje studenta iz kolegija i dopuštanje povratka radi nastavnik kolegija. Administrator te radnje ne izvodi.",
    directEnrolment: "Izravni upis studenta nije dostupan. Student se upisuje kodom kolegija.",
  },
} as const;

/** F4-OPE-R04 (OPE-20): the groups of a course, made and given a teacher by the administrator. */
export const courseGroupMessages = {
  newGroupHeading: "Nova grupa kolegija",
  nameLabel: "Naziv grupe",
  nameHint: "Najviše 80 znakova.",
  createOpen: "Dodaj grupu",
  create: "Izradi grupu",
  assignLabel: "Nastavnik grupe",
  assignPlaceholder: "Potvrđeni nastavnik",
  assignOpen: "Dodaj nastavnika",
  assign: "Dodijeli nastavnika",
  noTeachers: "Nema potvrđenih nastavnika koje bi se moglo dodijeliti.",
  teachersUnavailable: "Popis potvrđenih nastavnika trenutačno nije dostupan, pa se nastavnik grupe ne može dodijeliti.",
  created: "Grupa je izrađena.",
  assigned: "Nastavnik je dodijeljen grupi.",
  invalid: "Unos nije prihvaćen. Naziv grupe mora imati 1 do 80 znakova, bez razmaka na početku i na kraju.",
  ended: "Prijava je istekla. Prijavite se ponovno.",
  forbidden: "Nemate pravo na ovu radnju.",
  unknown: "Nije potvrđeno je li promjena spremljena na poslužitelju. Provjerite stanje popisa.",
  check: "Provjeri stanje",
} as const;

/** FUN-KOPIJA-WEB-ADMIN: "Novi kolegij" and "Kolegij za sljedeću godinu" of the administrator. */
export const newCourseMessages = {
  heading: "Novi kolegij",
  lead: "Administrator izrađuje kolegij s nositeljem i, po želji, seminarskim grupama. Nositelj ga zatim vidi među svojim kolegijima.",
  name: "Naziv kolegija",
  nameHint: "Najviše 160 znakova.",
  academicYear: "Akademska godina",
  aiPolicy: "AI pravilo kolegija",
  holder: "Nositelj kolegija",
  holderPlaceholder: "Potvrđeni nastavnik",
  groups: "Seminarske grupe",
  groupsHint: "Jedan naziv u retku, najviše 20 grupa, svaki do 80 znakova. Polje može ostati prazno.",
  submit: "Izradi kolegij",
  busy: "Izrađuje se…",
  teachersUnavailable: "Popis potvrđenih nastavnika trenutačno nije dostupan, pa se nositelj ne može odabrati. Osvježite prikaz.",
  noTeachers: "Ustanova nema potvrđenih nastavnika. Nastavnika potvrđujete u „Korisnici i uloge”.",
  nextYear: {
    heading: "Sljedeća akademska godina",
    action: "Kolegij za sljedeću godinu",
    title: "Kolegij za sljedeću godinu",
    lead: "Naziv, nositelj i nazivi grupa preuzeti su iz kolegija „{name}”; godina je {year}. Studenti, zadaci i radovi se ne prenose. AI pravilo nije dio popisa kolegija, pa provjerite odabrano.",
    holderGone: "Nositelj kolegija više nije potvrđeni nastavnik. Odaberite novog nositelja.",
    cancel: "Odustani",
  },
  errors: {
    nameRequired: "Upišite naziv kolegija.",
    nameTooLong: "Naziv može imati najviše 160 znakova.",
    yearInvalid: "Odaberite akademsku godinu.",
    policyInvalid: "Odaberite AI pravilo.",
    holderRequired: "Odaberite nositelja kolegija.",
    groupsTooMany: "Najviše 20 grupa.",
    groupTooLong: "Naziv grupe može imati najviše 80 znakova.",
    groupDuplicate: "Dvije grupe imaju isti naziv.",
  },
  outcome: {
    created: "Kolegij „{name}” je izrađen za akademsku godinu {year}. Nastavnici zadatke prenose sami: „Prenesi zadatke u drugi kolegij”.",
    conflict: "Kolegij s tim nazivom u toj akademskoj godini već postoji s drukčijim sadržajem (nositelj, AI pravilo ili grupe). Promijenite naziv ili sadržaj.",
    invalid: "Poslužitelj nije prihvatio podatke. Provjerite je li nositelj potvrđeni nastavnik vaše ustanove i jesu li nazivi grupa ispravni.",
    forbidden: "Kolegij može izraditi samo administrator ustanove.",
    unauthorized: "Prijava je istekla. Prijavite se ponovno.",
    unavailable: "Kolegij trenutačno nije moguće izraditi. Provjerite popis kolegija prije ponovnog pokušaja.",
  },
} as const;
