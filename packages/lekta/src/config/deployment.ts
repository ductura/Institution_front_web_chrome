/**
 * Ductura: Lektina datoteka s adresom i javnim ključem Lektina backenda zamijenjena je verzijom bez ikakvog
 * URL-a i ključa (PRILAGODBE.patch). Paket je čista logika: nema zadanog poslužitelja, pa `functionEndpoint`
 * vraća prazan niz, a prazno odredište znači "isključeno" (vidi tools/tool-analytics.ts). Okolina se i dalje
 * čita iz VITE_LEKTA_ENV, kao u Lekti.
 */
const requestedMode = String(import.meta.env.VITE_LEKTA_ENV || 'production').trim().toLowerCase();
if (requestedMode !== 'production' && requestedMode !== 'staging') {
  throw new Error(`Nepoznata Lekta build okolina: ${requestedMode}`);
}

export const DEPLOYMENT_CONFIG = {
  mode: requestedMode,
  supabaseUrl: '',
  supabaseAnonKey: '',
  functionEndpoint: (_name: string) => '',
  localRepairRunnerUrl: '',
  localRepairRunnerSha256: '',
} as const;
