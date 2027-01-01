export const todayMessages = {
  title: "Što danas",
  loading: "Učitavanje onoga što čeka…",
  unavailable: "Popis „Što danas” nije moguće učitati.",
  partial: "Dio podataka nije učitan, pa popis može biti nepotpun.",
  retry: "Učitaj popis ponovno",
  empty: "Danas ništa ne čeka na Vas.",
  toGrade: "Za ocjenu",
  requests: "Produljenje roka",
  mentorships: "Mentorstvo",
  questions: "Nepročitane poruke",
  upcoming: "Uskoro",
  courses: "Kolegiji",
  missing: "Rok je prošao, rad nije predan",
  missingNote: "Pojedini student može imati produljen rok.",
  missingCount: (n: number) => `nije predano: ${n}`,
  missingNames: "Tko nije predao",
  openTask: "Otvori",
  handedIn: (n: number, of: number) => `predano ${n} od ${of}`,
  headline: (n: number) => {
    const word = ["", "jedna", "dvije", "tri", "četiri"][n] ?? String(n);
    const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
    const one = n % 10 === 1 && n % 100 !== 11;
    return `Danas Vas ${few ? "čekaju" : "čeka"} ${word} ${one ? "stvar" : "stvari"}`;
  },
  waits: (days: number) => days < 1 ? "Čeka od danas" : `Čeka ${days} ${days % 10 === 1 && days % 100 !== 11 ? "dan" : "dana"}`,
  noName: "Rad bez imena",
  late: "predano nakon roka",
  until: (when: string) => `Traži do ${when}`,
  conversation: "Razgovor",
  unread: (n: number) => `nepročitano: ${n}`,
  more: (n: number) => `Prikaži još ${n}`,
  open: "Ocijeni",
  decide: "Odluči",
  answer: "Odgovori",
} as const;
