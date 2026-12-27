import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

export const selectionBubbleHr = {
  label: "Radnje za označeni tekst",
  menuLabel: "Izbornik teksta",
  // NAR-5: the right-click menu of an object in the text.
  object: {
    names: {
      image: "Slika", formula: "Formula", inlineFormula: "Formula", footnote: "Fusnota", crossReference: "Unakrsna referenca", citation: "Navod", table: "Tablica",
    } as Readonly<Record<string, string>>,
    other: "Umetnuti element",
    open: "Otvori",
    remove: "Ukloni",
  },
  actions: {
    bold: "Podebljano",
    italic: "Kurziv",
    cite: "Navod",
    stash: names.stash,
    clipboard: "U međuspremnik",
    comment: names.comment,
    openLink: "Otvori poveznicu",
    removeLink: "Ukloni poveznicu",
    "heading.level2": "U poglavlje",
    "heading.level3": "U podnaslov",
    "quote.back": "Vrati u odlomak",
    "list.leave": "Izađi iz popisa",
    openObject: "Otvori",
    tableToText: "Tablica u tekst",
    removeObject: "Ukloni",
  },
  // ED-CIJELI: prototype toolbar2.js showBub `menu-hl`.
  marker: "Marker ▾",
  // ED-ODABIR-KRATKI: "Više" widens the selection; the plus beside the caret offers the whole sentence.
  more: "Više",
  moreLabel: "Više mogućnosti",
  units: { sentence: "Označi rečenicu", paragraph: "Označi odlomak" },
  sentencePlus: "Komentiraj cijelu rečenicu",
  noUnit: "Ovdje nema cijele rečenice. Označite tekst ručno.",
  footnoteDone: "Označeni tekst je premješten u fusnotu.",
  stashed: "Tekst je odložen. Vraćate ga iz lijevog stupca, iz odjeljka Odloženo.",
  stashFailed: "Tekst nije odložen jer ga ovaj preglednik ne može spremiti.",
  failed: "To ovdje nije moguće.",
  paragraphEdge: "Odlomak je na rubu dokumenta.",
  paragraphMoved: "Odlomak je pomaknut.",
  blockRemoved: "Obrisano. Ctrl+Z vraća.",
  caseNothing: "Promjena slova ne mijenja označeni tekst.",
} as const;
