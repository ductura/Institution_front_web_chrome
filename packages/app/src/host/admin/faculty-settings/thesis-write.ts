// MEN-R04 / NF-7 OA-2: the one write on this screen. institution.thesis-settings.put { mentorConsentRequired }
//   -> 200 { mentorConsentRequired, changedAt }. A refusal or a wrong shape is never read as "saved".
import { createApi, type ApiOptions } from "@/client/api";

import { parseThesisSettings, type ThesisSettings } from "./thesis-read";

export type SaveOutcome =
  | { readonly kind: "saved"; readonly value: ThesisSettings }
  | { readonly kind: "signedOut" | "denied" | "invalid" | "unavailable" };

export async function saveThesisSettings(mentorConsentRequired: boolean, options?: ApiOptions): Promise<SaveOutcome> {
  try {
    const answer = await createApi(options)("institution.thesis-settings.put", { params: undefined, query: undefined, body: { mentorConsentRequired } });
    if (answer.ok) {
      const value = parseThesisSettings(answer.body);
      return value === null ? { kind: "unavailable" } : { kind: "saved", value };
    }
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
    if (answer.status === 400 || answer.status === 422) return { kind: "invalid" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
