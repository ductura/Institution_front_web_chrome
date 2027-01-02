// ED-POB-113 and ED-POB-114.b: the words of the line under the text and of the text color.
export const textLookHr = {
  underlineTitle: "Vrsta podcrtavanja",
  colorTitle: "Boja slova",
  lastColor: "Zadnja boja slova",
  lastColorOf: (name: string) => `Zadnja boja: ${name.toLowerCase()}`,
  styles: { single: "Jednostruko", double: "Dvostruko", dotted: "Točkasto", dashed: "Crtkano", wavy: "Valovito" },
  lineColor: "Boja crte",
  sameAsText: "Kao tekst",
  removeUnderline: "Ukloni podcrtavanje",
  removeColor: "Ukloni boju slova",
} as const;
