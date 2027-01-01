/** The student's search (STU-PRETRAGA): the button in the shell and the palette's words. */
export const searchText = {
  button: "Pretraga",
  title: "Pretraga",
  pages: "Stranice",
  sections: { main: "Glavne stranice", tools: "Alati i usluge", account: "Račun i pomoć" },
  labels: {
    student: "Pretraga zadataka, kolegija i obavijesti",
    teacher: "Pretraga kolegija, studenata, zadataka, radova i stranica",
    admin: "Pretraga osoba, kolegija i stranica",
    operator: "Pretraga stranica",
  },
  placeholders: {
    student: "Traži stranice i sadržaj",
    teacher: "Kolegij, student, zadatak ili rad",
    admin: "Osoba, kolegij ili stranica",
    operator: "Naziv stranice",
  },
  clearQuery: "Očisti upit",
  empty: "Ništa ne odgovara upitu.",
  loading: "Učitavanje…",
  incompleteRosters: "Neki popisi studenata nisu dostupni. Rezultati mogu biti nepotpuni.",
  peopleUnavailable: "Pretraga osoba trenutačno nije dostupna.",
  unavailable: "Pretraga trenutačno nije dostupna. Pokušajte ponovno.",
  due: "Rok",
  groups: { tasks: "Zadaci", courses: "Kolegiji", notices: "Obavijesti" },
  taskCount: (n: number): string => {
    const ten = n % 10;
    const hundred = n % 100;
    if (ten === 1 && hundred !== 11) return `${n} zadatak`;
    if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return `${n} zadatka`;
    return `${n} zadataka`;
  },
} as const;
