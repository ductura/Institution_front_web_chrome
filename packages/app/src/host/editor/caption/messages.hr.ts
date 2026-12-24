// ED-POB-94: the small window of a caption. The number ("Tablica 1.") is written by the sheet, never by the student.
export const captionHr = {
  open: "Naslov i izvor",
  names: { table: "Natpis tablice", image: "Natpis slike", codeBlock: "Naslov ispisa" },
  title: { table: "Naslov tablice", image: "Naslov slike", codeBlock: "Naslov ispisa" },
  source: "Izvor",
  sourceHint: "npr. izrada autora",
  alt: "Opis slike za čitač zaslona",
  number: "Broj se dodaje sam, upišite samo naslov.",
  keep: "Spremi",
  cancel: "Odustani",
  refused: "Natpis nije moguće spremiti. Unos je zadržan, provjerite tekst.",
} as const;
