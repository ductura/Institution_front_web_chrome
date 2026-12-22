// ED-CIJELI plan step 7: texts of the Pregled start screen item "Sažetak rada na jednoj stranici" (prototype
// review2.js r2digest dialog).
export const digestHr = {
  open: "Sažetak rada na jednoj stranici",
  title: "Sažetak rada",
  untitled: "Bez naslova",
  size: (words: string, range: string | null) => (range === null ? `${words} riječi` : `${words} riječi, traži se ${range}`),
  sizeLabel: "Opseg",
  structure: "Struktura",
  chapter: "poglavlje",
  wordsHead: "riječi",
  citationsHead: "navodi",
  noStructure: "Rad još nema poglavlja druge razine.",
  hypotheses: "Hipoteze",
  hypothesesNone: "nisu označene u tekstu",
  conclusion: "Zaključak počinje",
  conclusionNone: "još nije napisan",
  note: "Sažetak se slaže iz rada onakav kakav je sada.",
  copy: "Stavi u međuspremnik",
  copied: "Sažetak je u međuspremniku.",
  copyFailed: "Stavljanje u međuspremnik nije uspjelo.",
  close: "Zatvori",
} as const;
