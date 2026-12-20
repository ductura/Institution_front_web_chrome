/**
 * Ductura: zamjena za Lektin src/integration/katedra-capture.ts (dodaje je PRILAGODBE.patch).
 *
 * U Lekti funkcija sprema rezultat samo kad je sesija usla iz Katedre (postoji Katedra projekt);
 * za obicnog korisnika Lekte vraca false i ne radi nista. U Ducturi ulaza iz Katedre nema, pa je
 * ishod uvijek onaj za obicnog korisnika: false, bez spremanja i bez mreznog predaje.
 */
export function captureKatedraHandoffCandidate(_result: any, _profile: any, _settings: any): boolean {
  return false;
}
