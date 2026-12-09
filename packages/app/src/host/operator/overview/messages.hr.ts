/** Interface text of the operator's monitoring panel (MI-POCETNA): a summary of four existing reads, ids and counts only. */
export const overviewMessages = {
  title: "Nadzor sustava",
  retry: "Pokušaj ponovno",
  open: "Otvori",
  denied: "Za ovaj račun nije dostupno.",
  unavailable: "Trenutačno nije moguće učitati.",
  health: {
    title: "Stanje sustava",
    ok: "Sve usluge su u redu.",
    notReady: "Poslužitelj nije spreman.",
    draining: "Poslužitelj se gasi.",
    problems: "Usluge koje nisu u redu: {count}.",
    link: "Stanje sustava",
  },
  sessions: {
    title: "Aktivne sesije",
    total: "Ukupno aktivnih sesija: {count}.",
    institutions: "Ustanova s aktivnom sesijom: {count}.",
    link: "Aktivne sesije",
  },
  events: {
    title: "Događaji u zadnja 24 sata",
    count: "Zabilježenih događaja: {count}.",
    countMore: "Zabilježenih događaja: najmanje {count}.",
    none: "Nema zabilježenih događaja.",
    link: "Događaji sustava",
  },
  reports: {
    title: "Otvorene prijave problema",
    open: "Neriješenih prijava: {count}.",
    none: "Nema neriješenih prijava.",
    truncated: "Neriješenih prijava: najmanje {count}.",
  },
  links: "Stranice operatera",
  securityKey: "Sigurnosni ključ",
} as const;
