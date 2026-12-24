import { HIDDEN_TIME } from "../../../client/hidden-time";

const formatMinute = new Intl.DateTimeFormat("hr-HR", {
  dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zagreb",
});
/** The minute of a version, or that it is withheld while names are hidden. */
const when = (minute: string | null) => (minute === null ? HIDDEN_TIME : formatMinute.format(new Date(minute)));
const plural = new Intl.PluralRules("hr-HR");
const wordCount = (n: number) => `${n} ${plural.select(n) === "one" ? "riječ" : "riječi"}`;

/** "N nepromijenjenih odlomaka" in the right Croatian form; only says what is hidden. */
export function unchangedParagraphs(n: number): string {
  const last = n % 10, tens = n % 100;
  const word = last === 1 && tens !== 11 ? "nepromijenjeni odlomak"
    : last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? "nepromijenjena odlomka" : "nepromijenjenih odlomaka";
  return `${n} ${word}`;
}

export const comparisonHr = {
  title: "Usporedba verzija",
  submissions: "Usporedi predaje",
  round: "Pregled runde",
  roundNumber: (n: number) => `Pregled runde ${n}`,
  whatsNew: "Što je novo",
  timeline: "Vremenska traka predaja",
  compareWith: "Usporedi s …",
  from: "Od",
  to: "Do",
  onlyChanges: "Samo promijenjeno",
  unchangedParagraphs,
  loadingVersions: "Učitavanje verzija…",
  loadingComparison: "Učitavanje usporedbe…",
  versionsError: "Verzije se nisu učitale.",
  compareError: "Usporedba se nije učitala.",
  notFound: "Tražene verzije nisu dostupne.",
  empty: "Za usporedbu su potrebne dvije poslane verzije.",
  oneVersion: "Za sada postoji jedna verzija, pa se usporedba ne nudi.",
  samePoint: "Odabrali ste istu točku dvaput.",
  noChanges: "Nema razlike između odabranih verzija.",
  truncated: "Prikazan je samo dio razlika.",
  replay: "Otvori reprodukciju",
  sideBySide: "Dva lista usporedo",
  sideTitle: "Usporedba usporedo",
  before: "Prije",
  after: "Poslije",
  backToList: "Natrag na usporedbu",
  addedMark: "Dodano: ",
  removedMark: "Uklonjeno: ",
  retry: "Pokušaj ponovno",
  close: "Zatvori",
  roundOk: "U redu",
  sendBack: "Vrati na doradu",
  roundUnavailable: "Ovaj podatak trenutačno nije dostupan.",
  roundComments: "Vaši komentari",
  cDone: "riješeno",
  cOpen: "još otvoreno",
  cAnswered: "student je odgovorio, čeka Vas",
  cStudent: "pitanja koja je otvorio student",
  roundFlags: "Što je sustav označio",
  noFlags: "Ništa nije označeno.",
  roundOrigin: "Podrijetlo teksta",
  openOrigin: "Otvori izvještaj",
  oUnknown: "nepoznato podrijetlo",
  oAi: "umetnuto iz pomoćnika",
  draftHint: "Usporedba s trenutnim nacrtom trenutačno nije dostupna; usporediti se mogu samo poslane verzije.",
  openComments: "Otvori komentare",
  openReview: "Otvori Pregled",
  compactVersion: (revision: number, minute: string | null) => `V${revision} · ${when(minute)}`,
  version: (revision: number, minute: string | null) =>
    `Predaja, ${when(minute)}, verzija ${revision}`,
  added: (n: number) => `Dodano ${wordCount(n)}`,
  removed: (n: number) => `Uklonjeno ${wordCount(n)}`,
};
