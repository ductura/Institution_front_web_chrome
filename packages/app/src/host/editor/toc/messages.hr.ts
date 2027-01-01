// WEB-1602 (M5.3): the table of contents in the editor shell. Prototype
// "Struktura" (INVENTAR-editor E§3: ↑/↓, Alt+Shift+↑/↓, "Kopiraj sadržaj rada").
export const tocHr = {
  label: "Sadržaj",
  untitled: "Bez naslova",
  moveUp: "Premjesti poglavlje gore",
  moveDown: "Premjesti poglavlje dolje",
  moveHint: "Alt+Shift+↑/↓ premješta poglavlje s kursorom.",
  copy: "Stavi sadržaj rada u međuspremnik",
  copied: "Sadržaj rada: kopirano u međuspremnik.",
  copyFailed: "Sadržaj se nije mogao staviti u međuspremnik. Označite ga i upotrijebite prečac preglednika.",
  // ED-71: "Sadržaj na listu" (prototype features.js `#toc .tocbox`).
  sheetTitle: "Sadržaj",
  sheetEmpty: "Rad još nema naslova.",
  sheetLiterature: "Literatura",
  sheetLabel: "Sadržaj na listu",
  // Prototype features.js 229: "Popis tablica" and "Popis slika", a line "Tablica 1. Naslov" each.
  sheetTables: "Popis tablica",
  sheetFigures: "Popis slika",
  sheetTable: "Tablica",
  sheetFigure: "Slika",
  sheetListings: "Popis ispisa",
  sheetListing: "Ispis",
  sheetFormulas: "Popis formula",
  sheetFormula: "Formula",
  sheetAppendices: "Popis priloga",
  sheetIndex: "Kazalo pojmova",
  indexSee: (term: string) => `vidi ${term}`,
  indexSeeAlso: (term: string) => `vidi također ${term}`,
  settings: (list: string) => `Postavke popisa „${list}”`,
  settingsLabel: "Postavke popisa na listu",
  depth: "Dubina sadržaja na listu",
  depthTo: (level: number) => `Do ${level}. razine naslova`,
  refresh: "Osvježi",
  hide: "Sakrij popise s lista",
  sheetPrikazUntitled: "bez naslova",
  // ED-OGL-24: the sample's dialog "Sadržaj pri izvozu" (tools.js `toc`).
  exportTitle: "Sadržaj pri izvozu",
  exportNote: "Statični popis naslova ažurira se pri svakom izvozu.",
} as const;

// A chapter and the generated list of sources are separate destinations.
export function bibliographyLinkLabel(headings: readonly { readonly title: string }[]) {
  return headings.some(({ title }) => title.trim().toLowerCase() === tocHr.sheetLiterature.toLowerCase())
    ? "Popis izvora" : tocHr.sheetLiterature;
}
