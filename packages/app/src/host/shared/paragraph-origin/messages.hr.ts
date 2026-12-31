// Interface copy of "Nastanak po odlomcima" (NAST-POVIJEST-NASTANKA, first small step). Says how text came in, never
// who wrote it and never a verdict. Typed text gets no share (D-127). Text no range covers takes the map's name for it,
// never "praznina u zapisu", which names a break in the record itself (PRODUCT §7, C-8, D-137). No text claims or denies authorship beyond the
// map's own line, which is reused, not copied.
import { countHr, pluralHr } from "../../../../../../src/lib/i18n/hr";
import { markedTextMessages as mapText } from "../provenance/text-messages.hr";

/** The map's own name for text that no recorded range covers ("bez zapisa o načinu unosa"), reused, not copied. */
const UNRECORDED = mapText.factKind(null);
const UNRECORDED_CAPITAL = UNRECORDED[0]!.toUpperCase() + UNRECORDED.slice(1);

export const paragraphOriginMessages = {
  title: "Nastanak po odlomcima",
  intro: `Za svaki odlomak: koji je dio njegovih znakova zalijepljen, koji je uređivač primio bez tipkanja i bez potvrđenog izvora, a koji je dio ${UNRECORDED}. Isto vide student i nastavnik. Redoslijed je redoslijed teksta.`,
  basis: "Udio je dio znakova tog odlomka, izveden iz zapisa. Opisuje unos, ne ocjenjuje rad. Tekst upisan u Ducturi ova tablica ne broji.",
  context: "Isto izgleda i unos vlastitog teksta iz bilješki. Ovo je slika nastanka teksta, povod za razgovor, a ne zaključak.",
  unrecordedNote: `„${UNRECORDED_CAPITAL}” znači samo da za taj dio teksta nema zabilježenog odsječka podrijetla ili da se zabilježeni odsječak nije mogao smjestiti u tekst; ne govori ništa o načinu unosa.`,
  revision: (revision: number) => `Udjeli vrijede za verziju ${revision}.`,
  caption: `Odlomci sa zalijepljenim ili nepotvrđenim unosom ili s tekstom ${UNRECORDED}`,
  colParagraph: "Odlomak",
  colPasted: "Zalijepljeno",
  colUnknown: "Uneseno bez tipkanja, izvor nije opažen",
  colUnrecorded: UNRECORDED_CAPITAL,
  place: (place: number, opening: string) => `${place}. odlomak: ${opening}`,
  percent: (percent: number, characters: number) => (characters > 0 && percent === 0 ? "manje od 1 %" : `${percent} %`),
  none: "Prema zapisu, odlomci ove verzije nemaju zalijepljenog teksta ni unosa bez potvrđenog izvora.",
  others: (n: number) => `Ostali odlomci (${n}) prema zapisu nemaju zalijepljenog teksta ni unosa bez potvrđenog izvora.`,
  skipped: (n: number) =>
    `${countHr(n, "zabilježeni odsječak", "zabilježena odsječka", "zabilježenih odsječaka")} nije moguće smjestiti u tekst; ${pluralHr(n, "nije uračunat", "nisu uračunata", "nisu uračunati")}.`,
  loading: "Učitavanje nastanka po odlomcima…",
  noRanges: "Za ovaj rad još nema zabilježenih odsječaka podrijetla, pa nema ni udjela po odlomcima.",
  notSubmitted: "Oznake podrijetla nisu dostupne za predanu verziju rada, pa nema ni udjela po odlomcima.",
  unavailable: "Nastanak po odlomcima trenutačno nije moguće učitati. Pokušajte ponovno; zapis time nije zahvaćen.",
  notFound: "Rad nije pronađen.",
  signedOut: "Sesija je istekla. Prijavite se ponovno.",
  retry: "Pokušaj ponovno",
} as const;

// IDE-N12: one paragraph through the submitted rounds.
export const paragraphRoundsMessages = {
  title: "Jedan odlomak kroz predaje",
  show: "Prikaži odlomke",
  loading: "Učitavanje predaja…",
  retry: "Pokušaj ponovno",
  unavailable: "Tekst svih predaja trenutačno nije moguće učitati.",
  none: "U predajama nema odlomaka s tekstom.",
  paragraph: "Odlomak",
  earlierOnly: (opening: string) => `${opening} (nema ga u zadnjoj predaji)`,
  absent: "Odlomka nema u ovoj predaji.",
  withdrawn: "Tekst ove predaje nije dostupan.",
  same: "Bez promjene prema prethodnoj predaji.",
  added: "Nema ga u prethodnoj predaji.",
} as const;
