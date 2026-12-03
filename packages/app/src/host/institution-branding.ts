import type { UiLocale } from "@ductura/ui";

/** Display-only profile. A profile never grants membership or changes faculty rules. */
export type InstitutionBrand = {
  readonly mark: string;
  readonly university: string | null;
  readonly officialLogo: { readonly src: `/aplikacija/institution-branding/${string}`; readonly width: number; readonly height: number } | null;
};

type Profile = Omit<InstitutionBrand, "university"> & { readonly university: { readonly hr: string; readonly en: string } | null };

const UNIZG = { hr: "Sveučilište u Zagrebu", en: "University of Zagreb" } as const;

const profiles: ReadonlyMap<string, Profile> = new Map([
  ["erf", { mark: "ERF", university: UNIZG, officialLogo: { src: "/aplikacija/institution-branding/erf.png", width: 462, height: 75 } }],
  ["fpz", { mark: "FPZ", university: UNIZG, officialLogo: { src: "/aplikacija/institution-branding/fpz.png", width: 75, height: 77 } }],
]);

const fallback: InstitutionBrand = { mark: "D", university: null, officialLogo: null };

/** Called only with the institution slug returned by the existing session. */
export function institutionBrand(slug: string, locale: UiLocale): InstitutionBrand {
  const profile = profiles.get(slug);
  if (profile === undefined) return fallback;
  return { ...profile, university: profile.university === null ? null : profile.university[locale] };
}
