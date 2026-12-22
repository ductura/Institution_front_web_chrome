// MEN-R04 / NF-7 OA-2: the one write on this screen. institution.thesis-settings.put { mentorConsentRequired }
//   -> 200 { mentorConsentRequired, changedAt }. A refusal or a wrong shape is never read as "saved".
import { createApi, type ApiOptions } from "@/client/api";

import { invalidInput } from "../../institution/reads";
import { settleWrite } from "../../shared/actions/write-outcome";
import { parseThesisSettings, type ThesisSettings } from "./thesis-read";

export type SaveOutcome =
  | { readonly kind: "saved"; readonly value: ThesisSettings }
  | { readonly kind: "signedOut" | "denied" | "invalid" | "unavailable" };

export async function saveThesisSettings(mentorConsentRequired: boolean, options?: ApiOptions): Promise<SaveOutcome> {
  const outcome = await settleWrite(() => createApi(options)("institution.thesis-settings.put", { params: undefined, query: undefined, body: { mentorConsentRequired } }));
  if (outcome.kind === "done") {
    const value = parseThesisSettings(outcome.result.body);
    return value === null ? { kind: "unavailable" } : { kind: "saved", value };
  }
  if (outcome.kind === "unconfirmed") return { kind: "unavailable" };
  if (outcome.status === 401) return { kind: "signedOut" };
  if (outcome.status === 403) return { kind: "denied" };
  return { kind: invalidInput(outcome.status) ? "invalid" : "unavailable" };
}
