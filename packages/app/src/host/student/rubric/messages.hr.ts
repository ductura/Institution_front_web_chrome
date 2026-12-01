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
  loading: "Učitavanje povratne informacije…",
  empty: "Nastavnik još nije objavio povratnu informaciju.",
  unavailable: "Povratna informacija trenutačno nije dostupna.",
  gone: "Povratna informacija nije dostupna za ovaj rad.",
  retry: "Pokušaj ponovno",
} as const;
