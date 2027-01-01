import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

export const selectionBubbleHr = {
  dragItem: "Povuci stavku s podstavkama gore ili dolje, udesno za uvlačenje ili ulijevo za izvlačenje. Klik otvara alate. Esc odustaje.",
  dragBlock: "Povuci blok ili označene blokove; klik otvara alate. Za odustajanje pritisni Esc.",
  label: "Radnje za označeni tekst",
  menuLabel: "Izbornik teksta",
  // ED-POB-12: the repair of the finding pointed at.
  lekta: "Lekta",
  lektaFix: "Popravi",
  lektaReplace: "Zamijeni s",
  // NAR-5: the right-click menu of an object in the text.
  object: {
    names: {
      image: "Slika", formula: "Formula", inlineFormula: "Formula", footnote: "Fusnota", crossReference: "Unakrsna referenca", citation: "Navod", table: "Tablica",
    } as Readonly<Record<string, string>>,
    other: "Umetnuti element",
    /** The same names after "Otvori" and "Ukloni"; "element" where the thing has no name of its own. */
    accusative: {
      image: "sliku", formula: "formulu", inlineFormula: "formulu", footnote: "fusnotu", crossReference: "unakrsnu referencu", table: "tablicu",
    } as Readonly<Record<string, string>>,
    otherAccusative: "element",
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
  // EF-192: one sentence on the button for the actions whose name does not say what comes out of it. A tip only,
  // no standing words on the screen.
  help: {
    cite: "Povezuje označeni tekst s izvorom iz literature.",
    stash: "Miče označeni tekst u Odloženo, odakle ga možete vratiti.",
    clipboard: "Sprema označeni tekst u međuspremnik, da ga zalijepite drugdje.",
    comment: "Dodaje komentar ili pitanje uz označeni tekst.",
    removeLink: "Riječi ostaju, a poveznica s njih nestaje.",
    "heading.level2": "Odlomak postaje naslov poglavlja i ulazi u sadržaj.",
    "heading.level3": "Odlomak postaje podnaslov i ulazi u sadržaj.",
    "quote.back": "Citat ponovno postaje običan odlomak.",
    "list.leave": "Stavka izlazi iz popisa i postaje običan odlomak.",
    tableToText: "Retci tablice postaju običan tekst.",
    removeObject: "Briše element. Brisanje možete poništiti.",
  } as Readonly<Partial<Record<string, string>>>,
  askMentorDraft: "Pitanje mentoru: ",
  markerHelp: "Boja iza označenog teksta, da ga lakše nađete.",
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
