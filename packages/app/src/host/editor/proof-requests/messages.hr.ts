// Texts of the requested proofs (prototype nf2.js reqBlock; the rehearsal row for the counts).
export const proofRequestsHr = {
  /** The prototype's card (sources2.js 69, student). */
  title: "Mentor traži potvrdu",
  error: "Zahtjeve nastavnika trenutačno nije moguće dohvatiti.",
  retry: "Pokušaj ponovno",
  open: (n: number, done: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "navod čeka" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "navoda čekaju" : "navoda čeka"} potvrdu${done > 0 ? ` · priloženo ${done}` : ""}.`,
  label: (label: string | null) => label ?? "izvor koji više nije u radu",
  due: (day: string) => `rok ${day}`,
  overdue: (day: string) => `rok je istekao ${day}`,
  show: "Pokaži",
  attach: "Priloži",
} as const;

// Texts of the sources the mentor recommended or required (EDI-R12).
export const recommendedSourcesHr = {
  title: "Preporučeni izvori",
  loading: "Učitavam preporuke mentora…",
  error: "Preporuke mentora trenutačno nije moguće dohvatiti.",
  signedOut: "Prijava je istekla. Prijavite se ponovno da vidite preporuke mentora.",
  retry: "Pokušaj ponovno",
  none: "Mentor za sada nije preporučio nijedan izvor.",
  recommended: "preporučeno",
  required: "obvezno",
  only: "Vidite samo izvore koje je mentor namijenio studentu.",
} as const;
