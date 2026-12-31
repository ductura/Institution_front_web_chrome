export const matrixHr = {
  title: "Matrica literature",
  columns: ["Izvor", "Pitanje", "Metoda", "Nalaz", "Ograničenje"],
  hint: "Odaberite izvore iz rada. Iza odabranog odlomka umetnut ćete tablicu s jednim retkom po izvoru. Pitanje, metodu, nalaz i ograničenje upišite u tablicu na listu.",
  copy: "Čitatelji rada vidjet će tablicu. Nazivi izvora u njoj ne ažuriraju se automatski i ne računaju se kao navodi.",
  insert: "Umetni tablicu",
  cancel: "Odustani",
  position: "Postavite pokazivač u odlomak teksta pa ponovno otvorite matricu.",
  changed: "Rad se promijenio. Ponovno otvorite matricu i provjerite izvore.",
  invalid: "Provjerite tekst izvora. Jedna ćelija može sadržavati najviše 1000 znakova.",
  limit: (count: number) => `Odaberite najviše ${count} izvora po tablici.`,
  refused: "Tablica nije umetnuta. Provjerite možete li uređivati rad.",
  done: "Matrica literature umetnuta je u rad.",
} as const;
