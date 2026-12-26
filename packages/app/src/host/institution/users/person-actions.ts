// IDN-7: the end of a role on a set day, and a person leaving the institution, over the contract:
//   institution.role-expiry.post        {expiresAt | null, reason | null} -> {changed}
//   institution.person-offboarding.post {reason} -> {offboardingId | null, revokedRoles, closedSessions}
// Neither route has a preview or a read of the dates already set. One attempt per call and never a retry.
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { settleWrite } from "../../shared/actions/write-outcome";
import { invalidInput, type UserRoleName } from "../reads";

export type Refusal = "unauthorized" | "forbidden" | "notFound" | "conflict" | "invalid" | "unknown";
export type ExpiryOutcome = { kind: "changed" | "unchanged" | Refusal };
export type Offboarding = Extract<ApiResult<"institution.person-offboarding.post">, { ok: true }>["body"];
export type OffboardingOutcome = { kind: "done"; value: Offboarding } | { kind: Refusal };

export const MAX_REASON = 500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The end of the chosen day on this device's clock, as the route reads it; null for anything but a day ahead of `now`. */
export function expiryInstant(day: string, now: Date = new Date()): string | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!parts) return null;
  const [y, m, d] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const end = new Date(y, m - 1, d, 23, 59, 59, 0);
  if (end.getFullYear() !== y || end.getMonth() !== m - 1 || end.getDate() !== d) return null;
  return end.getTime() > now.getTime() ? end.toISOString() : null;
}

function refusal(status: number): Refusal {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409) return "conflict";
  return invalidInput(status) ? "invalid" : "unknown";
}

/** Sets (`expiresAt`) or removes (null) the day a role ends. */
export async function setRoleExpiry(
  personId: string, role: UserRoleName, expiresAt: string | null, reason: string, options: ApiOptions = {},
): Promise<ExpiryOutcome> {
  const why = reason.trim();
  if (!UUID.test(personId) || why.length > MAX_REASON) return { kind: "invalid" };
  const outcome = await settleWrite(() => createApi(options)("institution.role-expiry.post", {
    params: { userId: personId, role }, query: undefined, body: { expiresAt, reason: why === "" ? null : why },
  }));
  if (outcome.kind !== "done") return { kind: outcome.kind === "refused" ? refusal(outcome.status) : "unknown" };
  return { kind: outcome.result.body.changed ? "changed" : "unchanged" };
}

/** Ends a person's roles and sessions in the institution. The reason is required. */
export async function offboardPerson(personId: string, reason: string, options: ApiOptions = {}): Promise<OffboardingOutcome> {
  const why = reason.trim();
  if (!UUID.test(personId) || why === "" || why.length > MAX_REASON) return { kind: "invalid" };
  const outcome = await settleWrite(() => createApi(options)("institution.person-offboarding.post", {
    params: { userId: personId }, query: undefined, body: { reason: why },
  }));
  if (outcome.kind !== "done") return { kind: outcome.kind === "refused" ? refusal(outcome.status) : "unknown" };
  return { kind: "done", value: outcome.result.body };
}
