import { pluralHr } from "@/lib/i18n/hr";

const paragraph = (n: number | null) => n === null ? "odlomak" : `odlomak ${n}`;
export const huntMessages = {
  open: "Označi dva mjesta na traci",
  title: "Pronalaženje trenutka promjene",
  initial: (n: number | null) => `Označite dva mjesta za ${paragraph(n)}. Pomaknite traku i na svakom pritisnite odgovarajući gumb.`,
  still: "Ovdje je još takav",
  other: "Ovdje je već drukčiji",
  earlier: "Pomaknite traku na ranije mjesto gdje je odlomak još bio takav.",
  later: "Pomaknite traku na kasnije mjesto gdje je odlomak već drukčiji.",
  invalid: "Drugo stanje mora biti kasnije od prvoga. Pomaknite traku i označite ponovno.",
  missing: "Ovdje nema zabilježenog stanja odlomka. Pomaknite traku do njegove promjene.",
  gap: "Između oznaka nedostaje dio zapisa. Odaberite dva mjesta bez prekida između njih.",
  ask: (n: number | null, left: number) => `Je li ${paragraph(n)} ovdje još takav ili već drukčiji? Ostalo je najviše ${left} ${pluralHr(left, "korak", "koraka", "koraka")}.`,
  found: (step: number, when: string | null) => `Prema vašim odgovorima tražena je promjena ${step}${when ? `, u sesiji koja je počela ${when}` : ""}.`,
  before: "Prije",
  after: "Poslije",
  empty: "Odlomak nema teksta.",
  again: "Traži ponovno",
  close: "Zatvori",
  cancel: "Odustani",
};
