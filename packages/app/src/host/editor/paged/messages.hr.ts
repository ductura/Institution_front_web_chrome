export const pagedHr = {
  estimateHint: "Samo u prikazu bez razmaka između stranica",
  print: "Prikaz A4 s naslovnicom",
  printOn: "Uključen je prikaz A4. Na telefonu ostaje čitljiva veličina teksta.",
  coverCourse: "kolegij:",
  // FAK-20: the title page from the faculty's template and what the work already knows.
  workTypes: {
    short_paper: "Kratki rad", essay: "Esej", seminar_paper: "Seminarski rad", bachelor_thesis: "Završni rad",
    master_thesis: "Diplomski rad", specialist_thesis: "Specijalistički rad", doctoral_thesis: "Doktorski rad",
  },
  menu: "List podijeljen na stranice",
  on: "Prikazani su razmaci između stranica.",
  off: "List je opet u jednom komadu.",
  // ED-POB-70: the read-only view of two sheets side by side.
  twoPages: "Dvije stranice",
  twoPagesNote: "Samo za čitanje. Klik na stranicu vraća na pisanje.",
  twoPagesBack: "Natrag na pisanje",
  twoPagesPage: (n: number) => `Stranica ${n}`,
} as const;
