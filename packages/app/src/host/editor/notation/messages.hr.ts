// TEH-7: "Popis oznaka" and its window.
export const notationHr = {
  title: "Popis oznaka",
  entry: "Oznake iz formula, značenje upisujete Vi.",
  empty: "U radu još nema oznaka. Popis se slaže iz formula.",
  meaning: (symbol: string) => `Značenje oznake ${symbol}`,
  inFormulas: (numbers: readonly string[]) => `formule ${numbers.join(", ")}`,
  inText: "formula u tekstu",
  notInFormulas: "nije u formulama",
  note: "U rad ulaze samo oznake kojima ste upisali značenje, kao naslov „Popis oznaka” i jedan redak za svaku.",
  twoMeanings: (symbol: string, meanings: readonly string[]) => `Oznaka ${symbol} ima različita značenja: ${meanings.join(", ")}.`,
  twoSymbols: (meaning: string, symbols: readonly string[]) => `Pojam „${meaning}” ima različite oznake: ${symbols.join(", ")}.`,
  error: "Popis nije moguće upisati u rad. Zatvorite prozor i pokušajte ponovno.",
  save: "Spremi u rad",
  cancel: "Odustani",
} as const;
