// Interface copy of PG-2 "Tekst rada s oznakama podrijetla" (WEB-NF5-KARTA; NF-5; prototype pgPodrijetlo, INVENTAR
// NF5-PG2). The mark says where the text came from in words, next to the line; never who typed it, never a verdict.
// The assistant is only ever "Asistent" (Q-10). No rhythm and no measure of it here.
import { countHr } from "../../../../../../src/lib/i18n/hr";
import type { OriginKind } from "./origin";

const KIND: Record<OriginKind, string> = {
  typed: "napisano u Ducturi",
  assistant_inserted: "umetnuto iz Asistenta",
  assistant_match: "podudara se s odgovorom Asistenta",
  imported_file: "uvezeno iz datoteke",
  pasted_known: "zalijepljeno, izvor poznat",
  pasted_unknown: "zalijepljeno, izvor nije opažen",
};

const CAPITAL = Object.fromEntries(Object.entries(KIND).map(([kind, words]) => [kind, words[0]!.toUpperCase() + words.slice(1)])) as Record<OriginKind, string>;

export const markedTextMessages = {
  heading: "Tekst rada s oznakama podrijetla",
  revision: (revision: number) => `Oznake vrijede za verziju ${revision}.`,
  next: "Sljedeće lijepljenje ili prijenos",
  wordsNote: "Oznake su riječima uz crtu, ne samo bojom.",
  whoTyped: "Ductura ne zna tko je tipkao.",
  notProof: "Nije dokaz autorstva.",
  kind: (kind: OriginKind) => KIND[kind],
  markLabel: (kind: OriginKind, mark: number) => `${KIND[kind]}, oznaka ${mark}`,
  markStatus: (mark: number, count: number, kind: OriginKind) => `Oznaka ${mark} od ${count}: ${KIND[kind]}.`,
  noMarksInText: "U tekstu ove verzije nema lijepljenja, uvoza ni prijenosa iz Asistenta.",
  tableCaption: "Odsječci teksta (isti podaci kao oznake, bez boje i crte)",
  colText: "Odsječak",
  colKind: "Kako je ušao",
  colPlace: "Gdje u tekstu",
  place: (block: number) => `${block}. odlomak`,
  tableEmpty: "Nema odsječaka koji su ušli lijepljenjem, uvozom ili prijenosom.",
  factsHeading: "Kako je tekst ušao, po zapisu",
  factsIntro: "Broj zabilježenih odsječaka i njihova duljina u znakovima, po načinu unosa, za verziju iz oznaka. Tekst napisan u Ducturi ova tablica ne broji. Bez udjela i bez zbroja; brojke opisuju unos, ne ocjenjuju rad.",
  factsCaption: "Zabilježeni odsječci po načinu unosa",
  colWay: "Način unosa",
  colRanges: "Odsječaka",
  colCharacters: "Znakova",
  factKind: (kind: OriginKind | null) => (kind === null ? "bez zapisa o načinu unosa" : KIND[kind]),
  factsEmpty: "U ovoj verziji nema zabilježenih lijepljenja, uvoza ni prijenosa iz Asistenta.",
  noCount: "—",
  sentenceIntro: "Po zapisu ove verzije:",
  sentence: (kind: OriginKind, ranges: number, characters: number, share: string | null = null) =>
    `${CAPITAL[kind]}: ${share === null ? "" : `${share}, `}${countHr(ranges, "odsječak", "odsječka", "odsječaka")}, ${countHr(characters, "znak", "znaka", "znakova")}.`,
  showSegments: (kind: OriginKind) => `Pokaži odsječke: ${KIND[kind]}`,
  skipped: (count: number) => `Zabilježenih mjesta koja ne odgovaraju tekstu ove verzije: ${count}. Ona nisu prikazana.`,
  loading: "Učitavanje teksta rada…",
  unavailable: "Tekst rada s oznakama trenutačno nije moguće učitati. Pokušajte ponovno; zapis time nije zahvaćen.",
  retry: "Pokušaj ponovno",
} as const;
