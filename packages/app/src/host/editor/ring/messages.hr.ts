import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

export const ringHr = {
  label: "Alati za pisanje",
  all: "Svi alati", customise: "Prilagodi",
  titles: { text: "Krug za tekst", line: "Krug za prazan redak", cell: "Krug za ćeliju", block: "Krug za blok" },
  openObject: "Otvori", boxToText: "U običan tekst", blockUp: "Gore", blockDown: "Dolje",
  duplicate: "Udvostruči", removeBlock: "Ukloni blok", removeNote: "Ukloni fusnotu",
  help: "Odaberite do pet alata. Ako odaberete alat koji je već u krugu, zamijenit će mjesta. Ostali su uvijek pod „Svi alati”.",
  slot: (n: number) => `Mjesto ${n}`,
  unused: "Bez alata", reset: "Vrati zadano", save: "Spremi", atLeastOne: "Odaberite barem jedan alat.",
  gone: "Tekst se u međuvremenu promijenio. Označite ga ponovno.",
  goneCell: "Tablica se u međuvremenu promijenila. Kliknite ponovno u ćeliju.",
  bold: names.bold, italic: names.italic, underline: names.underline,
  mark: "Istakni", yellow: "Žuto", green: "Zeleno", blue: "Plavo", pink: "Ružičasto", noMark: "Bez boje",
  list: "Popis", bullets: "Točke", numbers: "Brojevi", noList: "Bez popisa",
  heading: "Naslov", h1: "Naslov 1", h2: "Naslov 2", h3: "Naslov 3", text: "Obični tekst",
  chooseTableSize: "Odaberi broj redaka i stupaca.",
  table: "Tablica", tableGrid: "Mreža", gridName: "Mreža za tablicu", image: "Slika", formula: "Formula",
  addRow: "+ Redak", newRow: "Novi redak", addColumn: "+ Stupac", newColumn: "Novi stupac",
  align: "Poravnaj", alignColumn: "Poravnaj stupac", left: "Lijevo", center: "Sredina", right: "Desno",
  aligned: (column: number, label: string) => `Poravnanje stupca ${column}: ${label.toLowerCase()}.`,
  minusRow: "− Redak", minusColumn: "− Stupac", removeRow: "Ukloni redak", removeColumn: "Ukloni stupac",
  remove: "Ukloni", row: "Redak", column: "Stupac", wholeTable: "Tablicu", removeTable: "Ukloni tablicu", tableRemoved: "Tablica je uklonjena.",
  // Drawn in the preview only, never written into the work.
  newHeading: "Novi naslov", firstItem: "Prva stavka", newTable: "Tablica. Upišite natpis", newImage: "Slika. Upišite natpis",
} as const;
