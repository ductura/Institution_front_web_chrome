/** ARH-C2: a grade or a level is saved only for the submission the teacher has on screen. */
export const shownSubmissionHr = {
  checking: "Provjeravamo koja je predaja prikazana.",
  unknown: "Nismo mogli provjeriti koja je predaja posljednja. Ništa nije spremljeno, a vaš je unos ostao u obrascu.",
  unshown: "Rad je predan, ali nije potvrđeno koja je predaja prikazana, pa se za nju ne može spremiti.",
  retry: "Provjeri ponovno",
  other: "Prikazana verzija nije posljednja predaja, pa se za nju ne može spremiti.",
  new: "Stigla je nova predaja. Ništa nije spremljeno, a vaš je unos ostao u obrascu.",
  withdrawn: "Predaja za koju ste unosili više nije važeća. Ništa nije spremljeno, a vaš je unos ostao u obrascu.",
  open: "Otvori posljednju predaju u novoj kartici",
  nowShown: "Sada je prikazano posljednje stanje rada. Pregledajte ga prije spremanja.",
  useInput: "Zadrži unos za prikazani rad",
} as const;
