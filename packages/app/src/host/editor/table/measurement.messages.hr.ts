// ED-NOV-08
export const measurementHr = {
  title: "Mjerenja",
  toggle: "Tablica mjerenja",
  hint: "Vrijednost i nesigurnost pišite s istim brojem decimala, nesigurnost s najviše dvije značajne znamenke.",
  quantity: "Veličina",
  value: "Vrijednost",
  uncertainty: "Nesigurnost (±)",
  unit: "Jedinica",
  insert: "Umetni tablicu mjerenja",
  tooPrecise: (row: number) => `Redak ${row}: nesigurnost ima više od dvije značajne znamenke.`,
  decimalsDiffer: (row: number) => `Redak ${row}: vrijednost i nesigurnost nemaju isti broj decimala.`,
} as const;
