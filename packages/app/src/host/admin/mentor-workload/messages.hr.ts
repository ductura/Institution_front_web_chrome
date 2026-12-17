// Interface text of "Opterećenje mentora" (WEB-MENTOR-OPTEREC): the administrator's read-only count of each mentor's mentees.
// A count, not a ranking and not a grade: the order is the server's.
export const mentorWorkloadMessages = {
  title: "Opterećenje mentora",
  lead: "Za svakog mentora ustanove prikazano je koliko studenata mentorira i koliko radova čeka njegov pregled. Brojke samo prikazuju stanje.",
  caption: "Opterećenje mentora ustanove",
  loading: "Učitavanje opterećenja mentora…",
  unavailable: "Opterećenje mentora trenutačno nije dostupno. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  empty: "Ustanova još nema mentora s dodijeljenim studentima.",
  asOf: "Stanje na dan: {when}",
  colMentor: "Mentor",
  colMentees: "Studenti",
  awaitingShort: "Za pregled",
  colAwaiting: "Radovi koji čekaju pregled",
  unnamed: "Bez prikazanog imena",
  transferTitle: "Prijenos mentorstva i zamjena",
  transferUnavailable: "Prijenos mentorstva i zamjena mentora još nisu dostupni u ovoj aplikaciji. Kad budu, otvarat će se odavde.",
} as const;
