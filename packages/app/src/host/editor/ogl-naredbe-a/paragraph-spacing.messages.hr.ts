// ED-POB-118: the words of line spacing, the space around a paragraph, its first line, border and shading. Loaded with
// the fields, on demand.
export const paragraphSpacingHr = {
  title: "Prored, razmaci i izgled",
  unset: "Po stilu ili pravilima",
  mixed: "Razno",
  other: "Druga vrijednost",
  lineSpacing: "Prored",
  spaceBefore: "Razmak prije",
  spaceAfter: "Razmak poslije",
  firstLineIndent: "Prvi redak",
  border: "Obrub",
  shading: "Podloga",
  noIndent: "Bez uvlake",
  firstLine: "Uvučen 1,25 cm",
  hanging: "Viseća uvlaka 1,25 cm",
  borders: { box: "Okvir", left: "Crta lijevo", bottom: "Crta ispod", double: "Dvostruki okvir", dashed: "Isprekidani okvir" },
  colors: {
    yellow: "Žuta", orange: "Narančasta", red: "Crvena", pink: "Ružičasta", purple: "Ljubičasta", blue: "Plava",
    lightBlue: "Svijetloplava", teal: "Tirkizna", green: "Zelena", lime: "Žutozelena", brown: "Smeđa", gold: "Zlatna", grey: "Siva",
  },
  deviation: (required: string) => `Odstupa od pravila zadatka: prored ${required}.`,
} as const;
