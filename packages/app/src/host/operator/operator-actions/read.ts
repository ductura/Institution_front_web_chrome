import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const OPERATION = "institution.operator-actions-second.get";
type Answer = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
/** ARH-S9d: the server may record a kind of action the contract here does not know yet, so `action` is any code. */
export type OperatorActionEntry = Omit<Answer["entries"][number], "action"> & { action: string };
export type OperatorActionsData = Omit<Answer, "entries"> & { entries: OperatorActionEntry[] };

type OperatorActionsRead = { kind: "ready"; data: OperatorActionsData } | { kind: "denied" | "unavailable" };
export type OperatorActionsState = OperatorActionsRead | { kind: "loading" };

/**
 * ARH-E8 (D-199): one read of institution.operator-actions-second.get through the shared client. The page sends no
 * institution: the server scopes the answer to the session's own. An answer that mixes institutions is not
 * shown at all ("unavailable"), so another faculty's entries never reach the page. 401/403 is "denied".
 */
export async function readOperatorActions(options?: ApiOptions): Promise<OperatorActionsRead> {
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query: {}, body: undefined });
    if (answer.ok) return new Set(answer.body.entries.map((entry) => entry.institutionId)).size > 1 ? { kind: "unavailable" } : { kind: "ready", data: answer.body };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
