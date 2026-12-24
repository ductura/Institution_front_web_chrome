// D-338 (srv#1967): whether each faculty lets the rhythm of typing be recorded, for the administrator.
//   institution.admin-rhythm-units.get -> the faculties by name, then the row without one
//   institution.admin-rhythm-unit.put  { unitId, enabled } -> the same two values
// Only an answer that names the value asked for is "saved"; a lost one is "unavailable", never a guess.
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { settleWrite } from "../../shared/actions/write-outcome";
import type { Part } from "../faculty-settings/read";
import { invalidInput } from "../reads";

export type RhythmUnit = Extract<ApiResult<"institution.admin-rhythm-units.get">, { ok: true }>["body"]["units"][number];
export type SaveKind = "saved" | "signedOut" | "denied" | "invalid" | "unavailable";

export async function readRhythmUnits(options?: ApiOptions): Promise<Part<readonly RhythmUnit[]>> {
  try {
    const result = await createApi(options)("institution.admin-rhythm-units.get", { params: undefined, query: undefined, body: undefined });
    if (result.ok) return { kind: "ready", value: result.body.units };
    return { kind: result.status === 401 ? "signedOut" : result.status === 403 ? "denied" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function saveRhythmUnit(unitId: string | null, enabled: boolean, options?: ApiOptions): Promise<SaveKind> {
  const outcome = await settleWrite(() =>
    createApi(options)("institution.admin-rhythm-unit.put", { params: undefined, query: undefined, body: { unitId, enabled } }));
  if (outcome.kind === "done") return outcome.result.body.unitId === unitId && outcome.result.body.enabled === enabled ? "saved" : "unavailable";
  if (outcome.kind === "unconfirmed") return "unavailable";
  if (outcome.status === 401) return "signedOut";
  if (outcome.status === 403) return "denied";
  return invalidInput(outcome.status) ? "invalid" : "unavailable";
}
