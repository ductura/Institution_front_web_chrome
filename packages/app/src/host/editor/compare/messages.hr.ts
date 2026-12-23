/** ED-OGL-26: the words of "Usporedba predaja" (sample review.js `compare`, `showDiff`). */
export const submissionCompareHr = {
  title: "Usporedba predaja",
  /** The sample's shorter title while there is nothing to choose. */
  few: "Usporedba",
  loading: "Učitavam predaje…",
  from: "Prije",
  to: "Poslije",
  label: (name: string, day: string) => `${name}, ${day}`,
  same: "Nema razlika u tekstu odlomaka.",
  previous: "Prethodna izmjena",
  next: "Sljedeća izmjena",
  place: (n: number, of: number) => `Izmjena ${n} od ${of}`,
  list: "Izmjene između dviju predaja",
  more: (first: number, last: number) => (first === last ? `Prikaži izmjenu ${first}` : `Prikaži izmjene ${first} do ${last}`),
  pending: "Zadnja predaja je u obradi. Za usporedbu će biti dostupna kad potvrda bude izdana.",
  history: "Povijest rada",
} as const;
