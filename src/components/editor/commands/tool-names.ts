import type { ToolCommand } from "./all-tools-logic";
import { sampleTitle } from "./command-glyphs";

/**
 * ED-POB-104, ED-POB-04: what Word and LibreOffice Writer call a tool, in Croatian and in English, by our command's id.
 * "Svi alati" and the "/" menu (triggers/items.ts) search this one list; neither shows them. The Croatian names are those of
 * Microsoft's Croatian Word help and of LibreOffice's Croatian interface (libreoffice-l10n-hr 24.2), in the form a
 * student types them, with the everyday words beside them ("slova", "crta"). A name stands only where our tool does the same:
 * no "copy", "paste" or "open", which mean something else there.
 */
export const TOOL_NAMES: Readonly<Record<string, string>> = {
  // Umetanje, Reference
  cite: "umetni navod, citat, umetni citat, reference, insert citation, zotero, mendeley, citiranje, referenca",
  newSource: "upravljanje izvorima, dodaj izvor, bibliografski unos, reference, manage sources, add new source",
  "sample:bibliography": "literatura, bibliografija, citirana djela, popis literature, upravitelj izvora, reference, bibliography, works cited, references, source manager",
  "sample:citationStyle": "stil navođenja, reference, citation style, apa, mla, chicago, harvard",
  "sample:importBib": "bibliografska baza podataka, reference, import references, bibtex, ris, zotero, mendeley",
  footnote: "umetni fusnotu, umetanje fusnote, bilješka ispod crte, reference, insert footnote, bilješka, napomena, podrubna",
  toFootnote: "odabir u fusnotu, označeno u fusnotu, convert to footnote",
  xref: "unakrsna referenca, umetni unakrsnu referencu, reference, insert cross-reference, cross reference, uputnica, referenca, vidi",
  sheetToc: "sadržaj na listu, tablica sadržaja, umetni tablicu sadržaja, kazalo, reference, table of contents, toc, pregled, popis slika, popis tablica, table of figures",
  table: "umetni tablicu, tabela, opis tablice, umetni opis, insert table, insert caption, natpis, umetni natpis",
  image: "umetni sliku, fotografija, opis slike, umetni opis, insert picture, insert image, insert caption, figure, photo, ilustracija, crtež, natpis, umetni natpis",
  "sample:link": "hiperveza, umetni hipervezu, umetni poveznicu, insert hyperlink, link, url, adresa",
  "sample:unlink": "ukloni hipervezu, remove hyperlink, unlink",
  "sample:math": "jednadžba, umetni jednadžbu, umetni formulu, insert equation, latex, matematika",
  "sample:inline": "jednadžba, equation, latex, matematika",
  "sample:chem": "chemical formula, jednadžba, spoj",
  "sample:code": "programski kod, code block, program, python",
  specialChar: "posebni znak, simbol, umetni simbol, poseban znak, posebni znakovi, insert symbol, special character, znakovi",
  "sample:pageBreak": "umetni prijelom stranice, ručni prijelom, nova stranica, insert page break, manual break, stranica, nova",
  "sample:cover": "naslovna stranica, umetni naslovnicu, insert cover page, title page, korice",
  "sample:bookmark": "knjižna oznaka, zabilješka, insert bookmark",
  importFile: "tekst iz datoteke, import, text from file",
  phrase: "fraza, brzi dijelovi, automatski tekst, quick parts, autotext, izrazi",
  dictate: "diktiraj, diktat, dictate, voice typing",
  // Polazno
  undo: "vrati, poništavanje, undo",
  redo: "vraćanje, redo, repeat",
  bold: "masno, debelo, bold",
  italic: "ukošeno, koso, italic",
  "sample:underline": "podvučeno, crta ispod, underline",
  "sample:strike": "prekriženo, crta preko, strikethrough",
  "sample:sub": "subscript",
  "sample:sup": "potencija, superscript",
  "sample:highlight": "isticanje, boja isticanja, istakni tekst, highlight",
  "sample:clean": "očisti oblikovanje, čišćenje oblikovanja, ukloni izravno oblikovanje, clear formatting, remove formatting, clear direct formatting",
  "sample:transform": "promijeni veličinu slova, change case, uppercase, lowercase",
  caseUp: "uppercase, change case",
  caseLow: "lowercase, change case",
  bulletItem: "grafičke oznake, popis s grafičkim oznakama, točke, bullets, bulleted list, unordered list, lista, natuknice, nabrajanje",
  numberedList: "numeriranje, popis brojeva, numbering, numbered list, ordered list, lista, brojevi, nabrajanje",
  quote: "citat, block quote, blockquote, navodnici",
  "sample:style": "stilovi, primijeni stil, naslov 1, odlomak, poravnaj, prored, styles, apply style, heading, paragraph, align, justify, line spacing, obostrano poravnanje",
  "bar:look": "prenositelj oblikovanja, format painter, clone formatting, format paintbrush",
  find: "traženje, zamjena, nađi i zamijeni, find and replace, search, find & replace",
  chapter: "novi naslov, new heading",
  // Pregled, Prikaz, Raspored, Datoteka
  outline: "navigacija, navigacijsko okno, navigator, navigation pane, document map, pregled strukture, outline",
  comment: "komentar, komentiraj, umetni komentar, insert comment, novi komentar, new comment",
  hole: "mjesto za dopunu, oznaka za poslije",
  history: "povijest verzija, inačice, version history, versions",
  compare: "usporedba teksta, usporedi dokumente, compare documents, razlike, verzije",
  "sample:changes": "evidentiranje promjena, praćenje promjena, track changes, record changes, snimanje promjena, evidentiraj promjene",
  nextChange: "track changes, next change",
  prevChange: "track changes, previous change",
  // The check runs by itself, so its name leads to the next mistake; the other entry switches it off.
  spellingNext: "provjera pravopisa, spelling, spell check, next error",
  spellingToggle: "automatska provjera pravopisa, check spelling as you type",
  stats: "brojanje riječi, brojenje riječi, broj riječi, broj znakova, word count",
  "sample:readAloud": "read aloud, text to speech",
  "sample:mode:read": "način rada za čitanje, read mode",
  focus: "cijeli zaslon, focus mode, full screen",
  reading: "zumiranje, veličina prikaza, zoom, immersive reader",
  shortcuts: "tipkovni prečaci, kratice, keyboard shortcuts",
  "sample:page": "postavke stranice, margine, usmjerenje, raspored, broj stranice, zaglavlje, podnožje, page setup, margins, orientation, layout, page number, header, footer, header and footer",
  docx: "spremi kao, izvoz u word, save as, download, export",
  "sample:export": "spremi kao, izvezi, save as, export",
  print: "ispis dokumenta, isprintaj, pregled ispisa, izvoz u pdf, print preview, export as pdf",
  "sample:part": "sažetak, uvod, zaključak",
  paragraph: "paragraf, obično",
  heading1: "h1, heading, title, heading 1",
  heading2: "naslov, cjelina, h2, heading 2",
  heading3: "naslov, podnaslov, h3, heading 3",
};

/** ED-POB-76: the same for the tools listed only where they apply (palette-sheet.ts). */
export const SHEET_NAMES: Readonly<Record<string, string>> = {
  findSource: "pronađi izvor, istraživač, search for source, smart lookup",
  editCite: "uredi citat, uredi navod, edit citation",
  removeCite: "ukloni citat, izbriši navod, remove citation",
  caption: "umetni opis, opis slike, opis tablice, insert caption",
  imagePlacement: "prelamanje teksta, položaj, wrap text, position",
  imageReplace: "promijeni sliku, change picture, replace image",
  tableToText: "pretvori tablicu u tekst, convert to text, table to text",
  chartBar: "umetni grafikon, stupčasti grafikon, insert chart, column chart",
  chartLine: "umetni grafikon, linijski grafikon, insert chart, line chart",
  chartScatter: "umetni grafikon, točkasti grafikon, raspršenje, insert chart, scatter chart",
  chartPie: "umetni grafikon, kružni grafikon, tortni grafikon, insert chart, pie chart",
  openLink: "otvori hipervezu, open hyperlink",
};

/** Every id with other names, for the test that each is a command of ours. */
export const NAMED_TOOLS: readonly string[] = Object.keys(TOOL_NAMES);

/** The commands as the dialog shows and searches them: the sample's own name, the label it replaced, and the other names. */
export const withToolNames = (commands: readonly ToolCommand[]): ToolCommand[] => commands.map((command) => ({
  ...command, label: sampleTitle(command.id, command.label), was: command.label,
  also: [command.also, TOOL_NAMES[command.id] ?? SHEET_NAMES[command.id]].filter(Boolean).join(", "),
}));
