import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { invalidInput } from "../../institution/reads";
import { settleWrite } from "../../shared/actions/write-outcome";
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
  const outcome = await settleWrite(() => createApi(options)("institution.branding.put", { params: undefined, query: undefined, body }));
  if (outcome.kind === "done") return { kind: "saved", branding: outcome.result.body };
  if (outcome.kind === "unconfirmed") return { kind: "unavailable" };
  if (outcome.status === 401) return { kind: "signedOut" };
  if (outcome.status === 403) return { kind: "denied" };
  return { kind: invalidInput(outcome.status) ? "invalid" : "unavailable" };
}
