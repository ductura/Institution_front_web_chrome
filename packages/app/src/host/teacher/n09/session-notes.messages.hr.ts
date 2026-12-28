import type { Phase } from "@/client/session-notes";

export const sessionNotesMessages = {
  by: "Student o ovoj sesiji",
  phase: "Faza rada",
  noPhase: "Bez oznake",
  phases: { plan: "Plan", writing: "Pisanje", revision: "Dorada" } satisfies Record<Phase, string>,
  earlier: (n: number): string => `Prijašnji zapisi: ${n}`,
  /** The day the note was written, which may be long after the session. */
  written: (date: string): string => `(zapisano ${date})`,
  add: "Dodaj bilješku",
  edit: "Uredi bilješku",
  actionOf: (action: string, session: number): string => `${action}, sesija ${session}`,
  title: (session: number): string => `Bilješka uz sesiju ${session}`,
  field: "Što ste radili?",
  hint: "Dobrovoljno i bez ocjene. Vidi je i nastavnik koji smije otvoriti ovaj rad. Prijašnji zapisi ostaju vidljivi.",
  save: "Spremi",
  saving: "Spremanje…",
  cancel: "Odustani",
  loading: "Učitavanje bilješki…",
  loadError: "Bilješke studenta trenutačno nisu dostupne.",
  noNote: "Uz ovu sesiju nema bilješke.",
  retry: "Pokušaj ponovno",
  empty: "Upišite bilješku ili odaberite fazu.",
  keep: "Bilješku možete promijeniti, ali ne i isprazniti.",
  tooLong: "Bilješka smije imati najviše 1000 znakova.",
  failed: {
    signedOut: "Prijava je istekla. Prijavite se ponovno pa pošaljite bilješku.",
    forbidden: "Uz ovaj rad ne možete dodati bilješku.",
    invalid: "Bilješka sadrži znak koji se ne može spremiti.",
    changed: "Bilješka je u međuvremenu promijenjena. Zatvorite uređivanje pa ponovno otvorite bilješku.",
    unavailable: "Nije potvrđeno da je bilješka zapisana. Pokušajte ponovno.",
  },
} as const;
