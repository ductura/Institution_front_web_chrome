/**
 * ARH-D1: the institution's administrators and network engineers, and the administrator's appointments over the
 * contract (institution.appointments.get, admin-appointment, network-engineer-appointment and -revocation). One attempt
 * per call and never a retry; an answer that does not prove the change is "unknown", and the screen asks to check.
 */

import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { gateOf, secondFactorPort, type Gate } from "../../auth/second-factor";
import { failed, type FailedKind } from "../reads";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Entry = Extract<ApiResult<"institution.appointments.get">, { ok: true }>["body"]["entries"][number];
export type Office = Exclude<Entry["role"], "teacher">;
export type Appointment = Entry & { readonly role: Office };

/** What the second factor still asks of this session after a 403; "pass" is a plain refusal. */
export type Refused = { readonly kind: "refused"; readonly gate: Gate };
export type AppointmentsRead = { readonly kind: "ok"; readonly value: readonly Appointment[] } | { readonly kind: Exclude<FailedKind, "denied"> } | Refused;

export type AppointmentAction = "appointAdmin" | "appointEngineer" | "revokeEngineer";
export type AppointmentOutcome =
  | { readonly kind: "done" | "unchanged" } // 200: changed now, or it already was so
  | { readonly kind: "signedOut" | "notFound" | "invalid" | "unknown" }
  | Refused;

/** The client does not expose why a 403 came, so the second factor itself is read. */
export const refusal = async (options: ApiOptions = {}): Promise<Refused> => ({
  kind: "refused", gate: gateOf(await secondFactorPort(createApi(options)).read()),
});

const isAppointment = (entry: Entry): entry is Appointment => entry.role !== "teacher";

export async function readAppointments(options: ApiOptions = {}): Promise<AppointmentsRead> {
  try {
    const result = await createApi(options)("institution.appointments.get", { params: undefined, query: {}, body: undefined });
    if (result.ok) return { kind: "ok", value: result.body.entries.filter(isAppointment) };
    const kind = failed(result.status);
    return kind === "denied" ? await refusal(options) : { kind };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Sends one action; the boolean says whether the server changed anything now. */
async function send(action: AppointmentAction, userId: string, options: ApiOptions): Promise<boolean | number> {
  const call = createApi(options);
  const input = { params: { userId }, query: undefined, body: {} };
  if (action === "revokeEngineer") {
    const result = await call("institution.network-engineer-revocation.post", input);
    return result.ok ? result.body.revoked : result.status;
  }
  const result = action === "appointAdmin"
    ? await call("institution.admin-appointment.post", input)
    : await call("institution.network-engineer-appointment.post", input);
  return result.ok ? result.body.appointed : result.status;
}

export async function changeAppointment(action: AppointmentAction, userId: string, options: ApiOptions = {}): Promise<AppointmentOutcome> {
  if (!UUID.test(userId)) return { kind: "invalid" };
  try {
    const answer = await send(action, userId, options);
    if (typeof answer === "boolean") return { kind: answer ? "done" : "unchanged" };
    if (answer === 401) return { kind: "signedOut" };
    if (answer === 403) return await refusal(options);
    if (answer === 404) return { kind: "notFound" };
    return { kind: [400, 413, 415, 422].includes(answer) ? "invalid" : "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}
