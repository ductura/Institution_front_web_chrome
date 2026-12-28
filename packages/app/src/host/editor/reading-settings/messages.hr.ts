// WEB-V20-POSTAVKE-DIJALOG: the Croatian text of the "Prikaz i čitanje" dialog (font, reading mode, read-aloud speed).
// Personal view settings. Line width and read-aloud speed also go to the account (POST-WEB-EDITOR-POSTAVKE); the rest stay here.
export const readingSettingsHr = {
  menu: "Prikaz i čitanje",
  marks: "Znakovi oblikovanja ¶",
  compact: "Sakrij margine između listova",
  title: "Prikaz i čitanje",
  spacing: "Ove su postavke za čitanje na zaslonu. Za Word i PDF koristite oblik stranice.",
  letterSpacingHelp: "Ako imate disleksiju, provjerite čitate li lakše uz veći razmak slova i riječi.",
  own: "Font za disleksiju mijenja samo tekst rada. Nova brzina vrijedi od sljedeće rečenice. Širina teksta i brzina čitanja spremaju se i na Vaš račun; ostalo ostaje u ovom pregledniku.",
  lineHeight: "Prored na zaslonu",
  customise: "Prilagodi alate",
  rowParts: "Sadržaj i komentari",
  contents: "Raspored lijevog stupca",
  font: {
    label: "Pismo za čitanje",
    standard: "Zadani",
    dyslexia: "Za disleksiju",
  },
  rate: {
    label: "Brzina čitanja naglas",
    slow: "Sporije",
    standard: "Zadana",
    fast: "Brže",
    faster: "Najbrže",
  },
  view: {
    shell: "Sučelje", dark: "Grafit", light: "Bjelokost",
    sheet: "Papir", sheetLight: "Svijetli", sheetDark: "Tamni",
    size: "Veličina teksta", smaller: "Manji", larger: "Veći", sizeSlider: "Veličina teksta od 85 do 170 posto",
  },
  pageZoom: { label: "Zum stranice", normal: "Uobičajeno", width: "Širina stranice", page: "Cijela stranica" },
  density: { label: "Gustoća panela", full: "Prostrano", compact: "Zbijeno" },
  simpleView: "Bez animacija i ukrasnih sjena u uređivaču",
  typewriter: "Zadrži redak pisanja u sredini",
  reset: "Vrati na zadano",
  resetDone: "Prikaz i čitanje vraćeni su na zadano.",
  done: "Gotovo",
} as const;
