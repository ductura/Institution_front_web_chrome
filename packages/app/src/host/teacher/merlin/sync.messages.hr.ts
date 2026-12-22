// NTE-MER-1: texts of the Merlin export overview. Croatian, no student data.
export const merlinSyncMessages = {
  title: "Pregled izvoza za Merlin",
  note: "Posljednji zahtjevi za paket ovog zadatka i njihovo stanje.",
  empty: "Za ovaj zadatak još nema pripremljenih paketa.",
  loading: "Učitavanje pregleda…",
  unavailable: "Pregled izvoza trenutačno nije moguće učitati. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  notFound: "Zadatak više nije dostupan.",
  states: {
    queued: "paket se priprema",
    ready: "paket je spreman",
    expired: "poveznica je istekla, pripremite novi paket",
  },
  failed: "paket nije pripremljen; pripremite novi paket",
  errors: {
    file_missing: "paket nije pripremljen jer nedostaje datoteka predanog rada; provjerite predaje i pripremite novi paket",
    too_large: "paket nije pripremljen jer je prevelik; javite se podršci",
    storage_unavailable: "paket nije pripremljen jer pohrana trenutačno nije dostupna; pokušajte ponovno kasnije",
  },
} as const;
