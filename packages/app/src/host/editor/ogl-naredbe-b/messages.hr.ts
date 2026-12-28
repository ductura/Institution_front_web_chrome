// ED-OGL-3b: the texts of the sample's overviews, as the sample words them (ogledni-rad tools.js, review.js, app.js).
import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

export const oglViewsHr = {
  close: "Zatvori",
  empty: "Nema stavki za ovaj pregled.",
  noHeading: "Rad",
  scope: { all: "Cijeli rad", chapter: "Ovo poglavlje", between: "Između poglavlja", within: "Unutar poglavlja" },
  titles: { outline: "Prve rečenice", seams: "Prijelazi u tekstu", terms: "Česti pojmovi", holes: "Mjesta za dopunu", helpWriting: "Smjernice za pisanje" },
  outlineSmall: (heading: string, words: number, citations: number) => `${heading}, ${words} riječi, ${citations} navoda`,
  abbreviations: "Pronađene kratice",
  hole: names.hole,
  termCount: (n: number) => String(n),
} as const;
