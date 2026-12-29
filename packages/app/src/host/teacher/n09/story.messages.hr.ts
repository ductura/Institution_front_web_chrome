import type { KindCount } from "./kinds";
import { kindMessages } from "./messages.hr";
import type { StoryRow } from "./story-rows";

type ChangeRow = Extract<StoryRow, { row: "change" }>;

export const storyMessages = {
  title: "Nastanak rada kao tekst i tablica",
  lead: "Iste promjene i isti brojevi kao u reprodukciji. Susjedne promjene spojene su u retke radi preglednosti, a njihov redoslijed ostaje kakav je u zapisu. Dulji tekst je skraćen.",
  limit: "Zapis prikazuje što je zabilježeno, a to nije isto što i proces pisanja.",
  noDate: "Bez datuma",
  day: (date: string | null, changes: number, kinds: readonly KindCount[]): string =>
    `${date ?? storyMessages.noDate}: ${kindMessages.countChanges(changes)}${kinds.length === 0 ? "" : ` (${kinds.map((k) => `${kindMessages.done[k.kind]} ${k.count}`).join(", ")})`}`,
  pickDate: "Odaberi dan po zagrebačkom vremenu",
  byReceipt: "Dan se određuje prema vremenu primitka zapisa na poslužitelju.",
  lastRecorded: (date: string, earlier: boolean) => earlier
    ? `Tog dana nema zabilježenih promjena. Posljednja je zabilježena ${date}`
    : `Posljednja promjena tog dana zabilježena je ${date}`,
  unknownDate: "Iz zapisa se ne može pouzdano odrediti stanje rada do kraja tog dana.",
  openRecorded: "Otvori rad do kraja odabranog dana u reprodukciji",
  sessionEnd: (date: string) => `Otvori rad nakon posljednje promjene u sesijama započetima ${date}`,
  dayEnd: (date: string) => `Otvori rad nakon posljednje zabilježene promjene za ${date}`,
  change: "Promjena",
  what: "Što",
  where: "Gdje",
  text: "Tekst",
  range: (first: number, last: number): string => (first === last ? String(first) : `${first} do ${last}`),
  jump: (label: string, first: number, last: number) =>
    first === last ? `${label} Otvori promjenu u reprodukciji` : `${label} Otvori početak raspona u reprodukciji`,
  place: ({ place }: Pick<ChangeRow, "place">): string =>
    place === null ? kindMessages.notInFinal : `Odlomak\u00a0${place.ordinal}${place.chapter === null ? "" : `, ${place.chapter}`}`,
  cell: (row: number, column: number, part: string) => `Redak ${row}, stupac ${column}, ${part}.`,
  removed: "Izbrisano:",
  inserted: "Dodano:",
  changes: (first: number, last: number): string => first === last ? `Promjena ${first}.` : `Promjene od ${first} do ${last}.`,
  proseTitle: "Nastanak rada",
  prose: "Čitaj i ispiši kao tekst bez tablice",
  print: "Ispiši",
  printPart: "Ispiši odabrani dio",
  printPicked: "Ispiši odabrano",
  cancel: "Odustani od odabira",
  pickHint: "Označite cijeli dan ili pojedine promjene u njemu.",
  picked: (n: number, all: number): string => `Odabrane promjene: ${n} od ${all}.`,
  pickDay: (date: string | null): string => `Odaberite cijeli dan: ${date ?? storyMessages.noDate}`,
  partTitle: ", odabrani dio",
  partNote: (n: number, all: number): string => `Ovaj ispis ne sadrži cijeli zapis. Odabrane promjene: ${n} od ${all}. Ostale nisu prikazane.`,
  partDay: (date: string | null, n: number, all: number): string => `${date ?? storyMessages.noDate}: odabrano ${n} od ${all}`,
  unlessRow: "Iznimke su navedene u retku.",
  noLevel: "Vrsta dokaza nije navedena.",
};
