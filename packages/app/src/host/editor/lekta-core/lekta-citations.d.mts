// Types of ./lekta-citations.mjs: only the parts the core reads. Keep in step with the Lekta pin.
export type ProvjeraCitataVrsta = "navod-bez-zapisa" | "zapis-bez-navoda" | "doslovni-citat-bez-stranice";
export function provjeriCitate(
  odlomci: { index: number; text: string; headingLevel?: number | null }[],
  profil?: string,
  jezik?: string,
): { nalazi: { vrsta: ProvjeraCitataVrsta; odlomak: number; tekst: string; poruka: string }[]; imaLiteraturu: boolean } | null;
