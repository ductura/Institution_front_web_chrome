import type { UiLocale } from "@ductura/ui";

import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

/** Display-only profile. A profile never grants membership or changes faculty rules. */
export type InstitutionBrand = {
  readonly mark: string;
  readonly university: string | null;
  readonly officialLogo: { readonly src: string; readonly width: number; readonly height: number } | null;
};

const OPERATION = "institution.branding.get";
/** institution.branding.get -> 200 {shortLabel, universityNameHr, universityNameEn, logo, sourceUrl, permissionNote, updatedAt}; every field null without a mark. */
export type InstitutionBranding = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];

/** The neutral Ductura mark: shown until the server answers, and whenever it has nothing or fails. */
export const NEUTRAL_BRAND: InstitutionBrand = { mark: "D", university: null, officialLogo: null };

/** The logo is shown only from this origin and under its own hash, so the address is never taken as given. */
export const sameOriginLogo = (logo: { readonly url: string; readonly sha256: string }) =>
  logo.url.startsWith("/") && !logo.url.startsWith("//") && logo.url.endsWith(`/${logo.sha256}`);

/** The loading screen's brand from the server's answer; a missing or odd field falls back to the neutral one. */
export function brandFromBranding(branding: InstitutionBranding | null, locale: UiLocale): InstitutionBrand {
  if (branding === null) return NEUTRAL_BRAND;
  const university = (locale === "en" ? branding.universityNameEn : branding.universityNameHr)?.trim() || null;
  const logo = branding.logo;
  return {
    mark: branding.shortLabel?.trim() || NEUTRAL_BRAND.mark,
    university,
    officialLogo: logo !== null && sameOriginLogo(logo) ? { src: logo.url, width: logo.width, height: logo.height } : null,
  };
}

/**
 * One read of the institution's mark through the shared client. Never throws: a refusal, an
 * unreachable server or an answer outside the contract is null, which is the neutral mark.
 */
export async function readInstitutionBranding(options?: ApiOptions): Promise<InstitutionBranding | null> {
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query: {}, body: undefined });
    return answer.ok ? answer.body : null;
  } catch {
    return null;
  }
}
