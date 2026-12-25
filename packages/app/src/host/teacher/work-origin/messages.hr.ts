import { countHr } from "../../../../../../src/lib/i18n/hr";
import { charactersGenitive } from "../n10/model";
import { overviewMessages } from "../work-overview/messages.hr";
import type { Way } from "./chapters";

const { kind, events } = overviewMessages;

/** The kinds carry the words of "Kako je rad nastao", so a colour and a word mean one thing on the whole page. */
export const originMessages = {
  title: "Odakle je tekst",
  way: { type: kind.type, paste: kind.paste, import: events.import, assistant: events.assistant, other: kind.other, none: "Bez zapisa" } satisfies Record<Way, string>,
  start: "Prije prvog naslova",
  whole: "Tekst rada",
  words: (n: number): string => countHr(n, "riječ", "riječi", "riječi").replace(/^\d+/, ""),
  in: (way: string, n: number): string => `${way} u ${countHr(n, "odlomku", "odlomka", "odlomaka")}`,
  part: "Dio trake je jedan odlomak.",
  open: "Otvorite ga za trenutak kad je ušao u rad.",
  hint: "Zapis pokazuje kako je tekst ušao u rad, a ne tko ga je smislio.",
  paragraph: (ordinal: number, way: string): string => `${ordinal}. odlomak, ${way}`,
  parts: (chapter: string | null): string => (chapter === null ? "Odlomci" : `Odlomci, ${chapter}`),
  loading: "Učitavam tekst rada…",
  noRanges: "Za ovaj rad još nema zapisa po odlomcima.",
  notSubmitted: "Odlomci se vide kad student preda rad. Do tada je ovdje samo tijek pisanja.",
  unavailable: "Tekst rada trenutačno nije dostupan.",
  retry: "Pokušaj ponovno",
  talk: "Za razgovor",
  talkEmpty: "Nema zabilježenih umetaka, uvoza, praznina ni napomena.",
  session: (n: number): string => `Sesija ${n}`,
  detailsUnread: "Uvoz i tekst iz AI pomoćnika trenutačno nisu dostupni.",
  notesUnread: "Napomene studenta trenutačno nisu dostupne.",
  smaller: (n: number, below: number): string => `Umetaka kraćih od ${charactersGenitive(below)}: ${n}, bez popisa.`,
  moment: {
    paste: (n: number): string => `Zalijepljeno ${countHr(n, "znak", "znaka", "znakova")}`,
    import: "Uvezena datoteka",
    assistant: "Tekst iz AI pomoćnika",
    gap: "Praznina u zapisu",
    session: "Sesija pisanja",
  },
  note: "Napomena studenta",
  all: (n: number): string => `Prikaži svih ${n}`,
  otherChapters: (n: number): string => `Još u aplikaciji: ${countHr(n, "poglavlje", "poglavlja", "poglavlja")}.`,
  /** On paper, where the window cannot be opened. */
  others: (n: number): string => `Još u aplikaciji: ${countHr(n, "stavka", "stavke", "stavki")}.`,
  count: (n: number): string => countHr(n, "stavka", "stavke", "stavki"),
} as const;
