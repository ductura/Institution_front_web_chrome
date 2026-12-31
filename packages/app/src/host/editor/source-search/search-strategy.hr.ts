export const searchStrategyHr = {
  title: "Strategija pretraživanja",
  hint: "Ispunite sva polja. Zapis će biti vidljiv čitateljima rada tek kad ga umetnete iza odabranog odlomka.",
  databases: "Pretražene baze",
  terms: "Pojmovi za pretraživanje",
  date: "Datum pretraživanja",
  criteria: "Kriteriji odabira izvora",
  insert: "Umetni strategiju u rad",
  position: "Postavite pokazivač u odlomak glavnog teksta pa pokušajte ponovno.",
  failed: "Zapis nije umetnut. Provjerite možete li uređivati rad pa pokušajte ponovno.",
  done: "Strategija je umetnuta u rad.",
  record: (databases: string, terms: string, date: string, criteria: string) =>
    `Strategija pretraživanja (${date}). Baze: ${databases}. Pojmovi: ${terms}. Kriteriji odabira izvora: ${criteria}`,
} as const;
