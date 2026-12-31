export const sendChecklistHr = {
  title: "Moj popis prije slanja",
  note: "Popis vidite samo Vi i čuva se na ovom uređaju. Oznake se brišu pri svakom slanju, a slanje nikad ne priječi.",
  empty: "Dodajte što želite provjeriti prije svakog slanja.",
  input: "Nova stavka",
  add: "Dodaj",
  remove: "Ukloni",
  removeLabel: (text: string) => `Ukloni: ${text}`,
  full: "Popis je pun.",
  failed: "Popis se na ovom uređaju ne može pročitati ni spremiti.",
} as const;
