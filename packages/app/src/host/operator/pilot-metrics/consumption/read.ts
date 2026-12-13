import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const OPERATION = "ops.institution-usage.get";
export type UsageData = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];

export type UsageRead =
  | { kind: "ready"; data: UsageData }
  | { kind: "denied" | "missing" | "unavailable" };

/**
 * NF-O-POTROSNJA-WEB: one institution and one month of ops.institution-usage.get, through the shared client
 * (which refuses an answer outside the closed contract). 401/403 is "denied" (the server decides who reads
 * which institution), 404 "missing", anything else "unavailable"; never a number the server did not give.
 */
export async function readUsage(institutionSlug: string, month: string, options?: ApiOptions): Promise<UsageRead> {
  try {
    const answer = await createApi(options)(OPERATION, { params: { institutionSlug }, query: { month }, body: undefined });
    if (answer.ok) return answer.body.month === month ? { kind: "ready", data: answer.body } : { kind: "unavailable" };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
    if (answer.status === 404) return { kind: "missing" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
