/** Display-only profile. A profile never grants membership or changes faculty rules. */
export type InstitutionBrand = {
  readonly mark: string;
  readonly university: string | null;
  readonly officialLogo: { readonly src: `/aplikacija/institution-branding/${string}`; readonly width: number; readonly height: number } | null;
};

const profiles: ReadonlyMap<string, InstitutionBrand> = new Map([
  ["erf", { mark: "ERF", university: "Sveučilište u Zagrebu", officialLogo: { src: "/aplikacija/institution-branding/erf.png", width: 462, height: 75 } }],
  ["fpz", { mark: "FPZ", university: "Sveučilište u Zagrebu", officialLogo: { src: "/aplikacija/institution-branding/fpz.png", width: 75, height: 77 } }],
]);

const fallback: InstitutionBrand = { mark: "D", university: null, officialLogo: null };

/** Called only with the institution slug returned by the existing session. */
export function institutionBrand(slug: string): InstitutionBrand {
  return profiles.get(slug) ?? fallback;
}
