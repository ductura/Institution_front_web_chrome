// TABLICA-XLSX-CSV-UVOZ-WEB: Croatian texts of the table import. Invented wording where the prototype has none.
import type { FileFailure } from "./read-file";

/** Croatian plural: 1, 21 → one; 2–4, 22–24 → few; the rest (and 11–14) → many. */
export const plural = (n: number, one: string, few: string, many: string): string =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

export const sheetImportHr = {
  groupLabel: "Uvoz tablice",
  choose: "Uvezi CSV ili .xlsx",
  fileLabel: "Datoteka tablice (.csv, .tsv, .txt ili .xlsx)",
  hint: "Datoteka se čita u pregledniku i ne šalje se nigdje. Najviše 2 MiB, 200 redaka, 26 stupaca i 3000 popunjenih ćelija.",
  reading: "Čitam datoteku…",
  readOnly: "Rad je predan, pa se tablica ne može mijenjati.",
  sourceSheet: "List u datoteci",
  hiddenSuffix: " (nije vidljiv u Excelu)",
  targetSheet: "List u kojem se tablica zamjenjuje",
  previewHeading: "Pregled uvoza",
  summary: (file: string, rows: number, columns: number, cells: number) =>
    `${file}: ${rows} ${plural(rows, "redak", "retka", "redaka")}, ${columns} ${plural(columns, "stupac", "stupca", "stupaca")}, popunjenih ćelija: ${cells}.`,
  replaces: (name: string, has: number) =>
    has === 0 ? `List „${name}” je prazan; uvoz ga popunjava.` : `Uvoz zamjenjuje cijeli sadržaj lista „${name}” (popunjenih ćelija: ${has}).`,
  confirm: "Uvezi",
  point: "Prije uvoza tablice",
  stopped: "Uvoz nije započeo. Provjerite sadržaj lista i je li rad spremljen na poslužitelju pa pokušajte ponovno.",
  confirming: "Uvozim…",
  cancel: "Odustani",
  retry: "Pokušaj ponovno",
  header: "Prvi redak izgleda kao zaglavlje i ostaje prvi redak tablice.",
  numbers: "Brojevi s decimalnim zarezom ili točkom pročitani su kao brojevi; tekst poput 007 ili 12% ostaje tekst.",
  merged: (n: number) => `Spojene ćelije (${n}) razdvojene su: vrijednost je ostala u prvoj ćeliji, ostale su prazne.`,
  formulasKept: (n: number) => `Formule (${n}) su uvezene i računaju se u tablici.`,
  formulasAsValues: (n: number) => `Formule koje uređivač ne može jednako izračunati (${n}) uvezene su kao zadnja izračunata vrijednost.`,
  formulasLost: (n: number) => `Formule koje uređivač ne podržava, a u datoteci nemaju izračunatu vrijednost (${n}), ostale su prazne ćelije.`,
  dates: (n: number) => `Datumi (${n}) su uvezeni kao tekst u obliku d.m.gggg.`,
  errors: (n: number) => `Pogrešaka u ćelijama (${n}) uvezeno je kao tekst.`,
  formulaLike: (n: number) => `Tekst koji počinje znakom = (${n}) ostao je tekst, a ne formula.`,
  legacyEncoding: "Datoteka nije u UTF-8 zapisu, pa je pročitana kao Windows-1250. Provjerite slova č, ć, š, ž i đ.",
  done: (rows: number, columns: number, name: string) => `Uvezeno u list „${name}”: ${rows} × ${columns}.`,
  partial: "Uvoz je prekinut: tablica je ostala djelomično promijenjena. Provjerite je li sve u redu ili ponovite uvoz.",
  cannotPlan: "Uvoz nije moguć jer bi tablica prešla ograničenja rada (ukupno najviše 3000 popunjenih ćelija u svim listovima).",
  noSheet: "List nije pronađen.",
  empty: "U datoteci nema nijedne popunjene ćelije.",
  tooLarge: {
    rows: (found: number, allowed: number) => `Datoteka ima ${found} ${plural(found, "redak", "retka", "redaka")}, a tablica može imati najviše ${allowed}. Ništa nije uvezeno.`,
    columns: (found: number, allowed: number) => `Datoteka ima ${found} ${plural(found, "stupac", "stupca", "stupaca")}, a tablica može imati najviše ${allowed}. Ništa nije uvezeno.`,
    cells: (found: number, allowed: number) => `Datoteka ima popunjenih ćelija: ${found}, a tablica može imati najviše ${allowed}. Ništa nije uvezeno.`,
    cell_text: (found: number, allowed: number) => `Jedna ćelija ima znakova: ${found}, a najviše ih smije imati ${allowed}. Ništa nije uvezeno.`,
  },
  failed: {
    file_too_big: "Datoteka je veća od 2 MiB. Odaberite manju datoteku. Ništa nije uvezeno.",
    old_office: "Ovo je stari Excelov zapis (.xls) ili zaštićena datoteka. Spremite je u Excelu kao .xlsx ili CSV pa pokušajte ponovno.",
    not_a_table: "Datoteka nije tablica u tekstualnom zapisu (CSV) ni .xlsx.",
    unreadable: "Datoteku nije moguće pročitati.",
    encrypted: "Datoteka je zaštićena lozinkom, pa je nije moguće pročitati.",
    unsupported_zip: "Ovo nije valjana .xlsx datoteka.",
    workbook_too_big: "Radna knjiga je prevelika za uvoz u pregledniku. Spremite samo potreban list kao CSV.",
  } satisfies Record<FileFailure, string>,
} as const;
