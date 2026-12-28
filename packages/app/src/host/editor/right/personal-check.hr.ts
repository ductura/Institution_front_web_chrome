export const personalCheckHr = {
  title: "Osobni podaci",
  help: "Pregledajte moguće osobne podatke u tekstu rada. Provjera se izvodi na ovom uređaju i ne mijenja tekst. Provjerite i sami tekst, tablice, slike i kod.",
  check: "Provjeri osobne podatke",
  changed: "Tekst se promijenio. Ponovite provjeru.",
  result: (n: number) => n ? `Mogućih osobnih podataka za pregled: ${n}.` : "U pregledanom tekstu nisu pronađeni prepoznatljivi obrasci osobnih podataka.",
  kinds: { name: "ime i prezime", oib: "mogući OIB", date: "datum", address: "adresa", email: "adresa e-pošte", phone: "telefonski broj" },
  jump: (index: number, kind: string) => `Idi na mjesto ${index} (${kind})`,
  more: "Prikaži još",
} as const;
