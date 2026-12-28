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

export const codeFileHr = {
  open: "Iz datoteke",
  choose: "Datoteka s kodom",
  hint: "Odaberite tekstualnu datoteku u zapisu UTF-8 do 1 MiB. Pregled je samo na ovom uređaju. Kod se ne izvršava.",
  first: "Od retka",
  last: "Do retka",
  count: (n: number) => `Broj redaka u datoteci: ${n}.`,
  includeName: "Uvrsti naziv datoteke u naslov ispisa",
  caption: (from: number, to: number) => from === to ? `Uvoz iz datoteke, redak ${from}` : `Uvoz iz datoteke, retci ${from}–${to}`,
  preview: "Pregled odabranog koda",
  notice: "Potvrdom se prikazani kod i naslov dodaju na kraj rada i spremaju kao uvezeni sadržaj. Provjerite sadrži li odabir lozinke ili osobne podatke.",
  confirm: "Dodaj na kraj rada",
  busy: "Pripremam uvoz…",
  invalid: "Odaberite tekstualnu datoteku u zapisu UTF-8 bez nedopuštenih upravljačkih znakova.",
  tooLarge: "Datoteka prelazi 1 MiB. Odaberite manju datoteku.",
  range: "Odaberite postojeće retke od prvog do posljednjeg, uključujući oba.",
  shorter: "Odaberite kraći isječak, do 400 redaka i 20 000 jedinica UTF-16.",
  empty: "Odabrani retci nemaju sadržaja.",
  name: "Naziv nije prikladan za naslov. Isključite dodavanje naziva datoteke.",
  refused: "Kod nije dodan. Provjerite je li rad još otvoren za uređivanje.",
} as const;
