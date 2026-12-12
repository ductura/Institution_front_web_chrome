// Interface copy of "Nastanak po odlomcima" (NAST-POVIJEST-NASTANKA, first small step). Says how text came in, never
// who wrote it and never a verdict. Typed text gets no share (D-127). No text claims or denies authorship beyond the
// map's own line, which is reused, not copied.
import { countHr } from "../../../../../../src/lib/i18n/hr";

export const paragraphOriginMessages = {
  title: "Nastanak po odlomcima",
  intro: "Za svaki odlomak: koji je dio njegovih znakova zalijepljen, a koji je uređivač primio bez tipkanja i bez potvrđenog izvora. Redoslijed je redoslijed teksta.",
  basis: "Udio je dio znakova tog odlomka. Opisuje unos, ne ocjenjuje rad. Tekst napisan u Ducturi ova tablica ne broji.",
  context: "Isto može izgledati student koji unosi vlastiti tekst iz bilješki. Ovo je slika nastanka teksta, povod za razgovor, a ne zaključak.",
  revision: (revision: number) => `Udjeli vrijede za verziju ${revision}.`,
  caption: "Odlomci sa zalijepljenim ili nepotvrđenim unosom",
  colParagraph: "Odlomak",
  colPasted: "Zalijepljeno",
  colUnknown: "Uneseno bez tipkanja, izvor nije opažen",
  place: (place: number, opening: string) => `${place}. odlomak: ${opening}`,
  percent: (percent: number, characters: number) => (characters > 0 && percent === 0 ? "manje od 1 %" : `${percent} %`),
  none: "U odlomcima ove verzije nema zalijepljenog teksta ni unosa bez potvrđenog izvora.",
  others: (n: number) => `Ostali odlomci (${n}) nemaju zalijepljenog teksta ni unosa bez potvrđenog izvora.`,
  skipped: (n: number) => `${countHr(n, "zabilježeni odsječak", "zabilježena odsječka", "zabilježenih odsječaka")} nije moguće smjestiti u tekst; nisu uračunati.`,
  loading: "Učitavanje nastanka po odlomcima…",
  noRanges: "Za ovaj rad još nema zabilježenih odsječaka podrijetla, pa nema ni udjela po odlomcima.",
  unavailable: "Nastanak po odlomcima trenutačno nije moguće učitati. Pokušajte ponovno; zapis time nije zahvaćen.",
  notFound: "Rad nije pronađen.",
  signedOut: "Sesija je istekla. Prijavite se ponovno.",
  retry: "Pokušaj ponovno",
} as const;
