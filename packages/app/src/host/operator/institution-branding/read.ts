import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import type { LogoMediaType } from "./upload";

export type Branding = Extract<ApiResult<"institution.branding.get">, { ok: true }>["body"];
export type BrandingState =
  | { readonly kind: "ready"; readonly branding: Branding }
  | { readonly kind: "denied" | "unavailable" };

/** institution.branding.get through the shared client; 401/403 is "denied", anything else that is not a 200 "unavailable". */
export async function readBranding(options?: ApiOptions): Promise<BrandingState> {
  try {
    const answer = await createApi(options)("institution.branding.get", { params: undefined, query: {}, body: undefined });
    if (answer.ok) return { kind: "ready", branding: answer.body };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

export type BrandingInput = {
  readonly shortLabel: string;
  readonly universityNameHr: string | null;
  readonly universityNameEn: string | null;
  readonly sourceUrl: string | null;
  readonly permissionNote: string | null;
  readonly logoMediaType: LogoMediaType | null;
  readonly logoBase64: string | null;
};
export type SaveOutcome =
  | { readonly kind: "saved"; readonly branding: Branding }
  | { readonly kind: "signedOut" | "denied" | "invalid" | "unavailable" };

/** institution.branding.put through the shared client: the one write of this screen. A refusal is never read as "saved". */
export async function saveBranding(body: BrandingInput, options?: ApiOptions): Promise<SaveOutcome> {
  try {
    const answer = await createApi(options)("institution.branding.put", { params: undefined, query: undefined, body });
    if (answer.ok) return { kind: "saved", branding: answer.body };
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
    if (answer.status === 400 || answer.status === 413 || answer.status === 415 || answer.status === 422) return { kind: "invalid" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
