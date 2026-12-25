import { countHr } from "../../../../../../src/lib/i18n/hr";
import type { MixKind } from "./session-mix";

/** The words of "Kako je rad nastao". The kinds carry the replay's own names, so a colour and a word mean one thing in both. */
export const overviewMessages = {
  kind: { type: "Upisano", replace: "Izmijenjeno", suggestion: "Prihvaćen prijedlog", paste: "Zalijepljeno", other: "Drugi unos" } satisfies Record<MixKind, string>,
  otherTitle: "Uvoz, AI pomoćnik, vraćena verzija ili unos bez tipkanja",
  removed: "Obrisano",
  events: { paste: "Zalijepljeno", import: "Uvezeno", assistant: "AI pomoćnik", restore: "Vraćena verzija", review: "Na pregled", submitted: "Predano" },
  chart: "Sesije pisanja",
  choose: "Stupac je jedna sesija. Odaberite ga za više.",
  heightMinutes: "Visina stupca je trajanje sesije.",
  column: (i: number, n: number): string => `Sesija ${i} od ${n}`,
  words: (n: number): string => countHr(n, "riječ dodana", "riječi dodane", "riječi dodano"),
  restoredWords: "ulazi u dodane riječi",
  more: "Više o sesiji",
  replayAll: "Pokreni",
  replayOne: "Pokreni ovu sesiju",
} as const;
