import { countHr } from "../../../../../../src/lib/i18n/hr";
import type { ExplanationContext } from "../../../../../../src/client/event-explanations";
import type { DraftProblem } from "./explanations";

export const eventNotesText = {
  context: {
    own_notes: "Iz mojih bilješki", dictated: "Diktirano", own_earlier_text: "Moj raniji tekst",
    moved_within_work: "Premješteno unutar rada", other: "Drugo",
  } satisfies Record<ExplanationContext, string>,
  by: "Objašnjenje studenta",
  add: "Objasni",
  change: "Promijeni objašnjenje",
  from: "Odakle je ovaj tekst?",
  text: "Nekoliko riječi, po želji",
  textNeeded: "Objašnjenje",
  seen: "Nastavnik i mentor ovo vide čim spremiš, i prije predaje. Ranija objašnjenja ostaju u zapisu.",
  counter: (used: number, max: number): string => `${used} od ${max} znakova`,
  save: "Spremi",
  saving: "Spremam…",
  cancel: "Odustani",
  saved: "Objašnjenje je zapisano.",
  earlier: (n: number): string => `Ranije: ${n}`,
  whole: "Cijelo objašnjenje",
  shorter: "Skrati",
  problem: {
    choose: "Odaberi odakle je tekst.",
    needsText: "Upiši objašnjenje.",
    tooLong: "Tekst je predug. Skrati ga na 1000 znakova.",
    characters: "Tekst sadrži znakove koji se ne mogu spremiti. Upiši ga ponovno bez njih.",
    same: "Takvo objašnjenje je već zapisano.",
  } satisfies Record<DraftProblem, string>,
  failed: {
    signedOut: "Prijava je istekla. Tekst je i dalje ovdje: prijavi se u drugoj kartici pa ponovno spremi.",
    forbidden: "Objašnjenje može dodati samo student čiji je ovo rad.",
    invalid: "Objašnjenje nije prihvaćeno. Skrati tekst ili ga upiši ponovno.",
    moved: "U međuvremenu je zapisano drugo objašnjenje i sada stoji iznad. Tvoj tekst je i dalje ovdje; spremi ga ako treba zamijeniti ono gore.",
    unknown: "Nije poznato je li objašnjenje zapisano. Tekst je i dalje ovdje; pokušaj ponovno.",
  },
  unread: "Objašnjenja studenta trenutačno nisu dostupna.",
  amendmentsUnread: "Dopune i osporavanja opisa trenutačno nisu dostupni.",
  retry: "Pokušaj ponovno",
  apart: (n: number): string => `Bez stavke na popisu: ${n}`,
  apartDetails: "Uvoz i tekst iz AI pomoćnika nisu učitani, pa njihova objašnjenja stoje ovdje.",
  amendment: "Dopuna opisa",
  dispute: "Osporavanje opisa",
  oldPlace: "Nije zabilježeno uz koji događaj.",
  onPaper: (n: number): string => `Još u aplikaciji: ${countHr(n, "objašnjenje", "objašnjenja", "objašnjenja")} bez stavke na popisu.`,
  cut: "Dulja objašnjenja ovdje su skraćena, cijela su u aplikaciji.",
} as const;
