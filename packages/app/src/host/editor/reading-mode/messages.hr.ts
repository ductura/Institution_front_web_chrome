// WEB-V20-NACIN-CITANJA: the Croatian text of the reading-mode controls (width, line spacing, letter spacing, paragraph gap).
// A personal view of the sheet in this browser; nothing here goes to the server.
const paragraphSteps = {
  standard: "Zadani", "0": "0 pt", "3": "3 pt", "6": "6 pt", "9": "9 pt", "12": "12 pt",
  wide: "14 pt", "18": "18 pt", wider: "22 pt", "24": "24 pt",
} as const;

export const readingModeHr = {
  title: "Način čitanja",
  help: "Mijenja samo prikaz lista u ovom pregledniku. Tekst rada ostaje isti.",
  reset: "Vrati na zadano",
  width: {
    label: "Širina retka",
    narrow: "Uža",
    standard: "Zadana",
    wide: "Šira",
  },
  lineHeight: {
    label: "Prored",
    standard: "Zadani",
    "1": "1,0", "1.15": "1,15", "1.5": "1,5", relaxed: "1,9", "2": "2,0", loose: "2,25",
  },
  letterSpacing: {
    label: "Razmak slova i riječi",
    standard: "Zadani",
    wide: "Veći",
    wider: "Najveći",
  },
  paragraphBefore: { label: "Prije odlomka", ...paragraphSteps },
  paragraphGap: { label: "Poslije odlomka", ...paragraphSteps },
} as const;
