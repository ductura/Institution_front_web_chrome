// WEB-V20-POSTAVKE-DIJALOG: the Croatian text of the "Prikaz i čitanje" dialog (font, reading mode, read-aloud speed).
// Personal view settings. Line width and read-aloud speed also go to the account (POST-WEB-EDITOR-POSTAVKE); the rest stay here.
export const readingSettingsHr = {
  menu: "Prikaz i čitanje",
  title: "Prikaz i čitanje",
  intro: "Osobne postavke. Širina teksta i brzina čitanja spremaju se i na Vaš račun; ostale ostaju u ovom pregledniku. Tekst rada ostaje isti.",
  spacing: "Samo za prikaz teksta na zaslonu. Format A4, pravila fakulteta i izvoz ostaju isti.",
  modeTitle: "Način čitanja",
  font: {
    label: "Font teksta rada",
    standard: "Zadani",
    dyslexia: "Za disleksiju",
    help: "Font za disleksiju mijenja samo tekst rada, ne i sučelje.",
  },
  rate: {
    label: "Brzina čitanja naglas",
    slow: "Sporije",
    standard: "Zadana",
    fast: "Brže",
    faster: "Najbrže",
    note: "Nova brzina vrijedi od sljedeće rečenice.",
  },
  view: {
    shell: "Sučelje", dark: "Grafit", light: "Bjelokost",
    sheet: "Papir", sheetLight: "Svijetli", sheetDark: "Tamni",
    size: (percent: number) => `Veličina teksta ${percent} %`, smaller: "Manji", larger: "Veći", sizeSlider: "Veličina teksta od 85 do 170 posto",
  },
  density: { label: "Gustoća panela", full: "Prostrano", compact: "Zbijeno" },
  typewriter: "Zadrži redak pisanja u sredini",
  reset: "Vrati na zadano",
  resetDone: "Prikaz i čitanje vraćeni su na zadano.",
  done: "Gotovo",
} as const;
