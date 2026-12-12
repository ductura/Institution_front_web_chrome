/** The student's search (STU-PRETRAGA): the button in the shell and the palette's words. */
export const searchText = {
  button: "Pretraga",
  title: "Pretraga",
  inputLabel: "Pretraga zadataka, kolegija i obavijesti",
  placeholder: "Upišite naziv zadatka ili kolegija",
  empty: "Ništa ne odgovara upitu.",
  loading: "Učitavanje…",
  unavailable: "Pretraga trenutačno nije dostupna. Pokušajte ponovno.",
  due: "rok",
  groups: { tasks: "Zadaci", courses: "Kolegiji", notices: "Obavijesti" },
  taskCount: (n: number): string => {
    const ten = n % 10;
    const hundred = n % 100;
    if (ten === 1 && hundred !== 11) return `${n} zadatak`;
    if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return `${n} zadatka`;
    return `${n} zadataka`;
  },
} as const;
