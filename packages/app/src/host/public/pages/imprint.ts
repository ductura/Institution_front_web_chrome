// PRAVO-IMPRESUM: the company details the /impresum page shows (Companies Act and Electronic Commerce Act).
// The owner enters the real values here before publishing; nothing is invented. A field left null shows
// IMPRINT_PENDING, so the page never states a value nobody has confirmed.

/** The company details, in the order the page shows them. */
export type ImprintDetails = {
  /** Registered company name. */
  readonly company: string | null;
  /** Registered seat (address). */
  readonly seat: string | null;
  /** Commercial court and registration number (MBS). */
  readonly register: string | null;
  /** Personal identification number of the company (OIB). */
  readonly oib: string | null;
  /** Share capital, paid in full or not. */
  readonly capital: string | null;
  /** Members of the management board. */
  readonly management: string | null;
};

/** Filled in by the owner; until then every field is null. */
export const IMPRINT: ImprintDetails = {
  company: null,
  seat: null,
  register: null,
  oib: null,
  capital: null,
  management: null,
};

/** What the page shows for a field the owner has not entered yet. */
export const IMPRINT_PENDING = "Podatak se upisuje prije objave.";

/** The field labels, in page order. */
export const IMPRINT_LABELS: readonly { readonly key: keyof ImprintDetails; readonly term: string }[] = [
  { key: "company", term: "Tvrtka" },
  { key: "seat", term: "Sjedište" },
  { key: "register", term: "Sud i matični broj subjekta (MBS)" },
  { key: "oib", term: "OIB" },
  { key: "capital", term: "Temeljni kapital" },
  { key: "management", term: "Uprava" },
];

/** The rows of the page: each label with its value, or the pending text. */
export function imprintRows(details: ImprintDetails = IMPRINT): readonly { readonly term: string; readonly text: string }[] {
  return IMPRINT_LABELS.map(({ key, term }) => ({ term, text: details[key] ?? IMPRINT_PENDING }));
}
