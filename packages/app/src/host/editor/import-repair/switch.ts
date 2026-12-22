// LM-D8-WEB (DAN-1643): whether the caller's faculty has Lekta's repair switched on in the editor
// (lekta.editor-repair.get -> 200 { enabled, changedAt }). The application's administrator sets it.
import { createApi, type ApiOptions } from "@/client/api";

export type RepairSwitch = "on" | "off" | "signedOut" | "unavailable";

/** Only an explicit `true` switches the repair on; a refusal is off, anything unreadable is "unavailable". */
export async function readRepairSwitch(options?: ApiOptions): Promise<RepairSwitch> {
  try {
    const answer = await createApi(options)("lekta.editor-repair.get", { params: undefined, query: {}, body: undefined });
    if (!answer.ok) return answer.status === 401 ? "signedOut" : answer.status === 403 ? "off" : "unavailable";
    const body: unknown = answer.body;
    const enabled = body && typeof body === "object" ? (body as { enabled?: unknown }).enabled : undefined;
    return enabled === true ? "on" : enabled === false ? "off" : "unavailable";
  } catch {
    return "unavailable";
  }
}
