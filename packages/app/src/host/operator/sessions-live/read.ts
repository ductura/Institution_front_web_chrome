import { createApi, type AccountKind, type ApiOptions, type ApiResult } from "@/client/api";

/**
 * The two doors of the same answer (Institution_server docs/contracts/operator-sessions-live.md §1):
 * the operator reads every institution through the operator path, the faculty's administrator only
 * their own through the institution path. Who may read either is the server's and the database's.
 */
const OPERATIONS = { all: "ops.sessions-live.get", institution: "institution.sessions-live.get" } as const;
export type Scope = keyof typeof OPERATIONS;

export type LiveSessionsData = Extract<ApiResult<"ops.sessions-live.get">, { ok: true }>["body"];
export type LiveSession = LiveSessionsData["sessions"][number];
export type LiveRole = LiveSession["role"];

type LiveRead = { kind: "ready"; data: LiveSessionsData } | { kind: "denied" | "unavailable" };
export type LiveState = LiveRead | { kind: "loading" };

/**
 * The scope of the page: the administrator's own institution, in any active space unless the account is the operator's
 * too; everyone else the page lets in is the operator.
 */
export const scopeOf = (role: string | null, accounts: readonly AccountKind[] = []): Scope =>
  role === "admin" || (accounts.includes("institution_admin") && !accounts.includes("operator")) ? "institution" : "all";

/**
 * An institution's answer names one institution at most. Should it name more (a server out of its own
 * contract), the page shows nothing rather than another institution's sessions.
 */
export function withinScope(scope: Scope, data: LiveSessionsData): boolean {
  if (scope === "all") return true;
  const ids = new Set([...data.byInstitution.map((entry) => entry.institutionId), ...data.sessions.map((session) => session.institutionId)]);
  return ids.size <= 1;
}

/**
 * WEB-OP-SESIJE-UZIVO: the first page of live sessions (at most 100) with the counts of the whole
 * scope, through the shared client, which also refuses an answer outside the closed contract (an extra
 * field such as a name or an e-mail included). 401/403 is "denied"; anything else is "unavailable".
 */
export async function readLiveSessions(scope: Scope, options?: ApiOptions): Promise<LiveRead> {
  try {
    const api = createApi(options);
    const request = { params: undefined, query: {}, body: undefined } as const;
    const answer = scope === "all" ? await api(OPERATIONS.all, request) : await api(OPERATIONS.institution, request);
    if (answer.ok) return withinScope(scope, answer.body) ? { kind: "ready", data: answer.body } : { kind: "unavailable" };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
