// ED-POB-97: the words of the windows a heading number, a list marker or a box name opens.
export const markerClickHr = {
  headingTitle: "Razina naslova",
  listTitle: "Vrsta popisa",
  bulletList: "Popis s oznakama",
  numberedList: "Numerirani popis",
  plain: "Običan tekst",
  cancel: "Odustani",
  numberStyle: "Oblik broja",
  bulletStyle: "Oblik oznake",
  automatic: "Automatski",
  startAt: "Počni od broja",
  startHint: "Prazno: nastavlja prethodno numeriranje.",
  startInvalid: (max: number) => `Upišite cijeli broj od 1 do ${max}.`,
  apply: "Primijeni",
  styles: {
    decimalDot: "1.", decimalParen: "1)", lowerLetterParen: "a)", upperLetterDot: "A.", lowerRomanDot: "i.", upperRomanDot: "I.", lowerRomanParens: "(i)", decimalMultilevel: "1.1",
    disc: "• puni krug", circle: "◦ prazni krug", square: "▪ kvadrat", dash: "– crtica",
  },
  boxName: (kind: string) => `${kind} ▾`,
  boxLabel: (kind: string) => `Vrsta okvira: ${kind}`,
};
