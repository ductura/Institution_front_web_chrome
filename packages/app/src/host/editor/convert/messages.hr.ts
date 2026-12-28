import { richBlocksMessages } from "@/components/editor/rich/blocks/messages.hr";

// ED-POB-99: "Pretvori u" and what the new form cannot carry. Names of the kinds are the style dialog's.
export const convertHr = {
  open: "Pretvori u…",
  menuLabel: "Pretvori u",
  box: "Okvir…",
  boxHeading: "Pretvori u okvir",
  now: "sada",
  tableToText: "Pretvori u tekst",
  targets: {
    paragraph: "Običan tekst", heading1: "Naslov rada", heading2: "Poglavlje", heading3: "Potpoglavlje",
    bulletItem: "Popis s oznakama", orderedItem: "Numerirani popis", quote: "Izdvojeni citat", table: "Tablica",
  } as Readonly<Record<string, string>>,
  // The box dialog's own names, so the two places never call one box by two names.
  boxes: richBlocksMessages.boxKinds as Readonly<Record<string, string>>,
  lossTitle: "Prije pretvaranja",
  lossIntro: "Sav tekst ostaje. Novi oblik ne može zadržati:",
  losses: {
    marks: "podebljano, kurziv, poveznice i ostalo oblikovanje slova",
    align: "poravnanje i uvlaku odlomka",
    level: "razinu stavke u popisu",
    variant: "vezu s drugom inačicom odlomka",
    references: "mjesto na koje upućuje unakrsna referenca, pa je poslije treba ponovno povezati",
    comments: "mjesto komentara na ovom tekstu",
    tableLook: "boje, spojene ćelije i položaj tablice",
    tableSizes: "širinu i poravnanje tablice i stupaca te visinu redaka",
    tableHeader: "istaknuti redak zaglavlja",
    tableCaption: "natpis i broj tablice: naslov i izvor ostaju kao obični odlomci",
    divider: "redak crtica ispod zaglavlja, koji samo odvaja zaglavlje od podataka",
    tableOrigin: "zapis o tome kako je tekst nastao: nastavnik će ga vidjeti kao unos bez potvrđenog izvora",
    cellOrigin: "zapis o tome kako je tekst nastao: ćelije ga ne čuvaju, pa tekst vraćen iz tablice nastavnik vidi kao unos bez potvrđenog izvora",
  },
  blockedTitle: "To se ne može pretvoriti",
  blocked: {
    nothing: "Tekst je već u tom obliku.",
    otherBlock: "Označite samo odlomke, bez slike, tablice, formule i koda.",
    atoms: "Taj oblik ne može držati navod, fusnotu, formulu ni unakrsnu referencu, a oni se ne smiju izgubiti. Prvo ih premjestite u drugi odlomak.",
    origin: "Zalijepljen ili uvezen tekst i tekst bez potvrđenog izvora ne mogu u tablicu jer ćelije ne čuvaju taj zapis.",
    originUnknown: "Zapis o tome odakle je ovaj tekst sada nije dostupan, a ćelije ga ne čuvaju.",
    tableInvalid: "Tablica bi bila prevelika. Označite manje redaka.",
  },
  toTable: "Pretvori u tablicu",
  between: "Stupce odvaja",
  separators: { tab: "Tabulator", semicolon: "Točka-zarez", pipe: "Znak |", line: "Ništa, svaki odlomak je redak" },
  tableSize: (rows: number, columns: number) => `${rows} × ${columns}`,
  previewLabel: "Pregled tablice",
  convert: "Pretvori",
  cancel: "Odustani",
  close: "U redu",
  /** Said to a screen reader once the text has its new form. */
  done: (kind: string) => `Pretvoreno u: ${kind}.`,
  refused: "Tekst se u međuvremenu promijenio. Pokušajte ponovno.",
} as const;
