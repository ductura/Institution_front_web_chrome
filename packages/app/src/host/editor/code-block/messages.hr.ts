// WEB-V21-STEM-KOD-BLOK: tekstovi bloka koda (izbornik Umetni, dijalog, prikaz u tekstu).
export const codeBlockHr = {
  insert: "Blok koda…",
  edit: "Svojstva bloka koda…",
  dialogTitle: "Blok koda",
  dialogHint: "Kod se samo prikazuje i uređuje kao tekst; ne izvršava se.",
  language: "Jezik",
  languageNone: "Bez jezika",
  languageNames: {
    // C++ has its own language (`cpp`); `c` covers C and C# (document schema v4, §4.2).
    c: "C, C#", cpp: "C++", html: "HTML", java: "Java", javascript: "JavaScript", matlab: "MATLAB", python: "Python",
    r: "R", sql: "SQL", verilog: "Verilog", vhdl: "VHDL",
  },
  caption: "Naslov ispisa (neobavezno)",
  captionCounter: (length: number, max: number) => `${length} od ${max} znakova`,
  captionTooLong: (length: number, max: number) => `Naslov je predug: ${length} od najviše ${max} znakova.`,
  refused: "Blok koda nije moguće spremiti. Unos je zadržan, provjerite jezik i naslov.",
  confirm: "Spremi",
  cancel: "Odustani",
  // Header of a block (prototype stem.js `.cbh`): "Ispis n.", the caption, language, caption and clipboard buttons.
  listingNumber: (n: number) => `Ispis ${n}.`,
  untitled: "bez naslova",
  languageButton: (name: string) => `${name} ▾`,
  languageNoneShort: "bez bojenja",
  captionButton: "Naslov",
  // "Kopiraj" of the prototype is outside the words §5 allows for kopir-; the toolbar's wording is used instead.
  copy: "U međuspremnik",
  copied: "Kod je u međuspremniku.",
  copyFailed: "Kod se nije mogao staviti u međuspremnik. Označite ga i upotrijebite prečac preglednika.",
  disabledSchema: "Formule i kod traže rad u novom obliku dokumenta.",
  disabledReadOnly: "Rad se ne može uređivati.",
} as const;
