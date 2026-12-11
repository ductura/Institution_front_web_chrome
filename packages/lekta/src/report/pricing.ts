/**
 * Ductura: zamjena za Lektin src/report/pricing.ts (dodaje je PRILAGODBE.patch), bez cjenika i naplate.
 *
 * Analiza (report/work-type-estimate.ts) iz cjenika treba samo popis naplatnih vrsta rada i provjeru
 * pripadnosti. Ovdje su iste vrste i ista provjera (`in` nad objektom s istim kljucevima, kao u Lekti),
 * bez iznosa, prozora slota i natpisa cjenika.
 */
export type ReportWorkType = 'seminarski' | 'zavrsni' | 'diplomski' | 'specijalisticki' | 'doktorski';

const VRSTE: Record<ReportWorkType, true> = {
  seminarski: true,
  zavrsni: true,
  diplomski: true,
  specijalisticki: true,
  doktorski: true,
};

export function isReportWorkType(value: unknown): value is ReportWorkType {
  return typeof value === 'string' && value in VRSTE;
}
