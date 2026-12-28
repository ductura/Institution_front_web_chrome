// ED-108: texts of the "Zalijepljeno. Što je ovo?" offer (prototype toolbar2.js `X.hooks.paste`, `menu-pnote`).
import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

export const pasteWhatHr = {
  title: "Zalijepljeno. Što je ovo?",
  record: "Zapis rada ovo bilježi kao lijepljenje. Isto vidi i nastavnik.",
  recorded: "Zalijepljeno. Zapis rada ovo bilježi kao lijepljenje. Isto vidi i nastavnik.",
  quote: "Stavi u navodnike",
  quoteHint: "navodnici i izvor",
  note: "Bilješka uz izvor",
  noteHint: "ne ide u tekst rada",
  stash: names.stash,
  stashHint: "miče iz teksta",
  keep: "Ostavi u tekstu",
  keepHint: "ostaje kako je",
  whichSource: "Bilješka uz koji izvor?",
  back: "Natrag",
  close: "Zatvori",
  quoted: "Tekst je u navodnicima. Upišite @ iza navodnika i odaberite izvor.",
  stashed: "Odloženo. Tekst je u lijevom panelu pod Odloženo.",
  noted: "Tekst je dodan kao bilješka uz izvor i maknut iz rada.",
  notedKept: "Bilješka je dodana uz izvor. Tekst se u međuvremenu promijenio, pa je ostao u radu.",
  noSources: "Najprije dodajte izvor kojem bilješka pripada.",
  failed: "Bilješku nije moguće dodati. Pokušajte ponovno.",
  stashFull: "Isječci su puni. Tekst je ostao u radu.",
  embedded: "Isječak ne može sadržavati umetke. Tekst je ostao u radu.",
  stashFailed: "Tekst nije moguće odložiti na ovom uređaju.",
  stale: "Tekst se u međuvremenu promijenio. Označite ga i odaberite ponovno.",
} as const;
