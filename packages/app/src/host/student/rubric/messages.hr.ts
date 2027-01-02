// WEB-V17-RUBRIC-STUDENT: the texts of the card "Kriteriji ocjenjivanja" on the assignment's board. Invented
// examples only. The card shows what the teacher will look at, level by level; it never shows a mark of the
// student's own work, a sum or a grade. OC-4: a weight or points are shown only as the teacher wrote them.
export const rubricText = {
  title: "Kriteriji ocjenjivanja",
  lead: "Ovo je opis onoga na što će nastavnik gledati u Vašem radu. Razine su opis, a ne bodovi.",
  leadScaled: "Ovo je opis onoga na što će nastavnik gledati u Vašem radu. Bodovi i težine su kako ih je upisao nastavnik.",
  leadUnread: "Ovo je opis onoga na što će nastavnik gledati u Vašem radu.",
  scaleUnread: "Bodovi i težine trenutačno nisu dostupni.",
  wordsOnly: "Opisna rubrika, bez bodova.",
  weight: "(težina: {n} %)",
  points: "(bodovi: {n})",
  loading: "Učitavanje kriterija…",
  unavailable: "Kriteriji trenutačno nisu dostupni. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  gone: "Kriteriji za ovaj zadatak nisu dostupni.",
  empty: "Nastavnik za ovaj zadatak nije naveo kriterije.",
  level: "Razina {n} od 3",
} as const;

export const publishedExerciseRubricHr = {
  heading: "Povratna informacija za vježbu",
  empty: "Nastavnik još nije objavio povratnu informaciju.",
  unavailable: "Povratna informacija trenutačno nije dostupna.",
  retry: "Pokušaj ponovno",
} as const;

// NF-N-OBRAZ-STUD-WEB: the card "Procjena nastavnika" of a regular assignment's work. Invented examples only.
// It shows what the teacher published, the level and its description per criterion and the explanation; no
// number, sum or order of the student against others, and no mark before the publication.
export const publishedAssessmentHr = {
  notApplicable: "Nije primjenjivo na ovaj rad.",
  heading: "Procjena nastavnika",
  loading: "Učitavanje procjene…",
  empty: "Procjena još nije objavljena.",
  unavailable: "Procjena trenutačno nije dostupna.",
  retry: "Pokušaj ponovno",
  gone: "Procjena za ovaj rad nije dostupna.",
  published: "Objavljeno: {date}.",
  corrected: "Ovo je ispravak: zamjenjuje ranije objavljenu procjenu.",
  levelOf: "Razina {n} od 3",
  mine: "Vaša samoprovjera: {status}.",
  mine_ispunjeno: "označeno kao ispunjeno",
  mine_radim: "u radu",
  mine_nesigurno: "označeno kao nesigurno",
  mine_neoznaceno: "nije označeno",
  differs: "Razlikuje se od razine nastavnika.",
  feedbackHeading: "Obrazloženje nastavnika",
} as const;

// NF-N-OCJENA-WEB: the published working grade is shown separately from the official entry in Merlin or ISVU.
export const studentGradeHr = {
  heading: "Radna ocjena",
  note: "Objavljena radna ocjena Vašeg nastavnika u Ducturi nije konačna. Službeni upis obavlja se zasebno u Merlinu ili ISVU-u.",
  unavailable: "Ocjena trenutačno nije dostupna.",
  retry: "Pokušaj ponovno",
  gradeNames: { "1": "1 (nedovoljan)", "2": "2 (dovoljan)", "3": "3 (dobar)", "4": "4 (vrlo dobar)", "5": "5 (izvrstan)", pass: "Zadovoljio", fail: "Nije zadovoljio" } as Readonly<Record<string, string>>,
  points: (value: number, max: number): string => `${value.toLocaleString("hr-HR")} od ${max.toLocaleString("hr-HR")} bodova`,
  from: (previous: string): string => `prije: ${previous}`,
  reasonIs: (reason: string): string => `Razlog: ${reason}`,
  historyHeading: "Povijest ocjene",
} as const;

// IDE-F3-WEB-RUBRIKA-SAMOPROVJERA: the student's own check against the rubric while writing. A personal note:
// no grade, no level, no number or sum, never sent to the teacher.
export const selfCheckHr = {
  heading: "Samoprovjera po kriterijima",
  note: "Osobna bilješka: vidite je samo Vi, u ovom pregledniku. Ne šalje se nastavniku i nije ocjena.",
  part: (name: string) => `Dio: ${name}`,
  wholeWork: "Tekst prije prvog poglavlja",
  marks: { ispunjeno: "Mislim da je ispunjeno", radim: "Još radim na tome", nesigurno: "Ne znam je li ispunjeno" },
  markOf: (mark: string, criterion: string) => `${mark}: ${criterion}`,
  overview: "Pregled po kriterijima",
  status: { ispunjeno: "Označeno kao ispunjeno", radim: "U radu", nesigurno: "Označeno kao nesigurno", neoznaceno: "Još nije označeno" },
  inParts: (parts: string) => `u dijelovima: ${parts}`,
  link: "Poveži s odlomkom",
  linkOf: (criterion: string) => `Poveži s odlomkom: ${criterion}`,
  jump: (excerpt: string) => `Idi na: „${excerpt}”`,
  jumpOf: (excerpt: string, criterion: string) => `Idi na: „${excerpt}”, ${criterion}`,
  unlink: "Ukloni vezu",
  unlinkOf: (criterion: string) => `Ukloni vezu: ${criterion}`,
  noPassage: "Najprije kliknite u odlomak s tekstom.",
  gone: "Povezani odlomak više nije u tekstu.",
  notSaved: "Bilješka se ne može spremiti u ovom pregledniku; vrijedi dok je stranica otvorena.",
} as const;
