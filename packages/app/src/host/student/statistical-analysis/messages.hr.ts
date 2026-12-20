/** STE-STA-1: texts of the interpretation sentence and the APA table (student, /student/statisticka-analiza). Neutral wording: no ranking, no grading, no comparing of people. */
export const statisticalAnalysisText = {
  interpretation: {
    descriptive: "Za varijablu „{name}” srednja vrijednost iznosi {mean} (SD = {sd}, n = {n}).",
    descriptiveUndefined: "Za varijablu „{name}” srednja vrijednost nije definirana (n = {n}).",
    descriptiveMissing: " Nedostaje vrijednosti: {missing}.",
    frequencyOne: "U varijabli „{name}” najčešća je vrijednost „{value}” ({count} od {n}, {share} %).",
    frequencyTie: "U varijabli „{name}” jednako su česte vrijednosti {values} ({count} od {n}, {share} %).",
    frequencyNone: "Varijabla „{name}” nema vrijednosti za prikaz.",
    correlation: "Između varijabli „{a}” i „{b}” povezanost je {strength}{direction} (r = {r}, n = {n}).",
    correlationUndefined: "Između varijabli „{a}” i „{b}” povezanost nije definirana (n = {n}).",
    correlationNote: "Povezanost ne znači uzročnost.",
    strength: { negligible: "zanemariva", weak: "slaba", moderate: "umjerena", strong: "jaka" },
    direction: { positive: " i pozitivna", negative: " i negativna" },
  },
  apa: {
    tableLabel: "Tablica {number}",
    variable: "Varijabla",
    descriptive: { title: "Opisna statistika", n: "n", mean: "M", sd: "SD", median: "Mdn", min: "Min", max: "Maks" },
    frequencies: { title: "Učestalost vrijednosti za varijablu {name}", value: "Vrijednost", count: "f", share: "%", other: "Ostale vrijednosti" },
    correlation: { title: "Pearsonovi koeficijenti korelacije", name: "Varijabla" },
    noteLabel: "Napomena.",
    noteUndefined: "n.d. = nije definirano.",
    noteDescriptive: "M = srednja vrijednost, SD = standardna devijacija, Mdn = medijan.",
    noteCorrelation: "Prikazani su koeficijenti r; n se razlikuje među parovima.",
    undefinedCell: "n.d.",
    diagonal: "—",
  },
} as const;
