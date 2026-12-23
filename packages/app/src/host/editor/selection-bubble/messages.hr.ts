export const selectionBubbleHr = {
  label: "Radnje za označeni tekst",
  menuLabel: "Izbornik teksta",
  actions: {
    bold: "Podebljano",
    italic: "Kurziv",
    cite: "Navod",
    stash: "Odloži",
    clipboard: "U međuspremnik",
    comment: "Komentar",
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
