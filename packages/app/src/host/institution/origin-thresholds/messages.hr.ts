// Interface text of "Pragovi po vrsti podrijetla" (PIL-P1-PRAGOVI-ADMIN; P-1 rule 12). No text judges a
// student: a threshold only decides which neutral label the summary shows (u skladu / za pregled / prekoračeno).
import { originText } from "../../shared/provenance/origin-messages.hr";
import type { ReadRefusal, Strictness, ThresholdKind, WriteRefusal } from "./contract";

const strictness = { hard: "Strogi", soft: "Blagi" } satisfies Record<Strictness, string>;

export const thresholdMessages = {
  title: "Pragovi po vrsti podrijetla",
  lead: "Fakultet za ove vrste podrijetla teksta može upisati prag u postotcima. Nema zadanih pragova: vrsta bez upisanog praga u sažetku nema oznaku.",
  notice: "Prag nije ocjena studenta i ne blokira predaju. Student vidi isto što i nastavnik.",
  kinds: {
    assistant_inserted: originText.kindAssistantInserted,
    assistant_match: originText.kindAssistantMatch,
    imported_file: originText.kindImportedFile,
    pasted_known: originText.kindPastedKnown,
    pasted_unknown: originText.kindPastedUnknown,
  } satisfies Record<ThresholdKind, string>,
  listTitle: "Vrste podrijetla",
  loading: "Učitavam pragove.",
  none: "Bez praga",
  // No "·" in the interface (DIZ-POPR-TEKST): the percent, then the kind after a comma.
  shown: (percent: number, kind: Strictness) => `${String(percent).replace(".", ",")} %, ${strictness[kind].toLowerCase()}`,
  percent: "Prag (%)",
  hint: "Prag je cijeli broj od 0 do 100. Iznad strogog praga sažetak piše „prekoračeno”, iznad blagog „za pregled”. Udio se računa po znakovima od svih zabilježenih unosa u radu. Zaštitnog pojasa nema, pa i mala razlika preko praga mijenja oznaku.",
  percentInvalid: "Upišite cijeli broj od 0 do 100.",
  strictnessLabel: "Vrsta praga",
  strictnessPick: "Vrsta praga",
  strictnessMissing: "Odaberite vrstu praga.",
  strictness,
  // The two fields have no label of their own in the row: a screen reader hears which kind each belongs to.
  fieldFor: (label: string, kind: string) => `${label} – ${kind}`,
  save: "Spremi",
  remove: "Ukloni prag",
  // The visible name first (WCAG 2.5.3), then the kind, so the remove buttons differ.
  removeFor: (kind: string) => `Ukloni prag – ${kind}`,
  saved: (n: number) => (n === 1 ? "Prag je spremljen na poslužitelju." : `Pragovi su spremljeni na poslužitelju (${n}).`),
  removed: "Prag je uklonjen. Vrsta je opet bez praga.",
  retry: "Pokušaj ponovno",
  reload: "Ponovno učitaj pragove",
  stale: "Pragove nije moguće ponovno učitati, pa prikaz možda nije ažuran. Ponovno učitajte pragove.",
  denied: "Pragove fakulteta vidi i mijenja samo administrator ustanove.",
  readErrors: {
    signedOut: "Prijava nije valjana. Prijavite se ponovno.",
    denied: "Pragove fakulteta vidi i mijenja samo administrator ustanove.",
    unavailable: "Pragove trenutačno nije moguće učitati. Pokušajte ponovno.",
  } satisfies Record<ReadRefusal, string>,
  writeErrors: {
    signedOut: "Prijava nije valjana. Prijavite se ponovno.",
    denied: "Pragove fakulteta vidi i mijenja samo administrator ustanove.",
    invalid: "Poslužitelj nije prihvatio ove vrijednosti. Osvježite stranicu, provjerite polja i pokušajte ponovno.",
    notSent: "Vrijednosti nisu poslane jer nisu ispravne. Provjerite polja.",
    unconfirmed: "Promjena nije potvrđena. Ponovno učitajte pragove.",
  } satisfies Record<WriteRefusal, string>,
} as const;
