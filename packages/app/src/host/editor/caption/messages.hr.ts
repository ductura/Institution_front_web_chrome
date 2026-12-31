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
  // ED-POB-128: a notice, not a fault: not every faculty asks for a mention of every table and picture.
  mentions: "Spominje se",
  unmentioned: { table: "U tekstu nema upućivanja na ovu tablicu.", image: "U tekstu nema upućivanja na ovu sliku." },
  // ED-POB-175: the same notice for a table or picture the text only points at.
  onlyAside: { table: "Ova je tablica samo spomenuta u zagradi. Napišite u tekstu što se iz nje vidi.", image: "Ova je slika samo spomenuta u zagradi. Napišite u tekstu što se na njoj vidi." },
  beforeChapters: "Prije prvog poglavlja",
  place: (chapter: string, nth: number) => (nth > 1 ? `${chapter}, ${nth}. mjesto` : chapter),
  refused: "Natpis nije moguće spremiti. Unos je zadržan, provjerite tekst.",
} as const;
