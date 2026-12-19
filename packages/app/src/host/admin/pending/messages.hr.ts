// ADM-PRG-1: interface text of "Što čeka mene" on the administrator's overview.
export const pendingMessages = {
  title: "Što čeka mene",
  loading: "Učitavanje…",
  empty: "Ništa ne čeka.",
  kind: {
    candidate: "Kandidat za mentora",
    courseRequest: "Zahtjev za kolegij",
    export: "Izvoz podataka",
    problem: "Prijava problema",
  },
  action: {
    candidate: "Pregledaj nastavnike",
    courseRequest: "Otvori kolegije",
    export: "Otvori izvoz",
    problem: "Otvori prijave",
  },
  unnamed: "Osoba bez imena",
  ageUnknown: "Vrijeme nije poznato",
  ageNow: "Upravo",
  ageHours: "{n} h",
  ageDays: "{n} d",
  colKind: "Vrsta",
  colWhat: "Opis",
  colAge: "Čeka",
  colAction: "Radnja",
} as const;
