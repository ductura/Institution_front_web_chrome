const nothing = "Ništa nije spremljeno na poslužitelju, a vaš je unos ostao u obrascu.";
// An earlier send of the same input got no answer, so nobody may say that nothing was saved.
const unsure = "Ne znamo je li spremljeno na poslužitelju, provjerite rad. Vaš je unos ostao u obrascu.";
const couldNotCheck = "Nismo mogli provjeriti koja je predaja posljednja.";
const arrived = "Stigla je nova predaja.";
const noLonger = "Predaja za koju ste unosili više nije važeća.";

/** ARH-C2: a grade or a level is saved only for the submission the teacher has on screen. */
export const shownSubmissionHr = {
  checking: "Provjeravamo koja je predaja prikazana.",
  unknown: `${couldNotCheck} ${nothing}`,
  unshown: "Rad je predan, ali nije potvrđeno koja je predaja prikazana, pa se za nju ne može spremiti.",
  retry: "Provjeri ponovno",
  other: "Prikazana verzija nije posljednja predaja, pa se za nju ne može spremiti.",
  new: `${arrived} ${nothing}`,
  withdrawn: `${noLonger} ${nothing}`,
  open: "Otvori posljednju predaju u novoj kartici",
  nowShown: "Sada je prikazano posljednje stanje rada. Pregledajte ga prije spremanja.",
  useInput: "Zadrži unos za prikazani rad",
  kept: "Unos se sada odnosi na prikazani rad. Provjerite ga pa spremite.",
  checked: "Provjereno. Možete nastaviti s unosom.",
  unconfirmed: "Ne znamo je li spremljeno na poslužitelju, provjerite rad.",
  unsure: { unknown: `${couldNotCheck} ${unsure}`, new: `${arrived} ${unsure}`, withdrawn: `${noLonger} ${unsure}` },
} as const;
