// WEB-V17-RUBRIC-STUDENT: the texts of the card "Kriteriji ocjenjivanja" on the assignment's board. Invented
// examples only. The card shows what the teacher will look at, level by level; it never shows a mark of the
// student's own work, a number, a sum or a grade.
export const rubricText = {
  title: "Kriteriji ocjenjivanja",
  lead: "Ovo je opis onoga na što će nastavnik gledati u Vašem radu. Razine su opis, a ne bodovi.",
  loading: "Učitavanje kriterija…",
  unavailable: "Kriteriji trenutačno nisu dostupni. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  gone: "Kriteriji za ovaj zadatak nisu dostupni.",
  empty: "Nastavnik za ovaj zadatak nije naveo kriterije.",
  level: "Razina {n} od 3",
  noDescriptor: "Bez opisa.",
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
  heading: "Procjena nastavnika",
  loading: "Učitavanje procjene…",
  empty: "Procjena još nije objavljena.",
  unavailable: "Procjena trenutačno nije dostupna.",
  retry: "Pokušaj ponovno",
  gone: "Procjena za ovaj rad nije dostupna.",
  published: "Objavljeno: {date}.",
  corrected: "Ovo je ispravak: zamjenjuje ranije objavljenu procjenu.",
  levelOf: "Razina {n} od 3",
  noDescriptor: "Bez opisa.",
  feedbackHeading: "Obrazloženje nastavnika",
} as const;
