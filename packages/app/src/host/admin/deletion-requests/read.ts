import { createApi, type ApiResult } from "@/client/api";

import { gateOf, secondFactorPort, type SecondFactorPort } from "../../auth/second-factor";
import { failed, type Read } from "../../institution/reads";

const GET = "institution.deletion-requests.get";
const POST = {
  approve: "institution.deletion-request-approve.post",
  reject: "institution.deletion-request-reject.post",
} as const;

export type Decision = keyof typeof POST;
export type PendingRequest = Extract<ApiResult<typeof GET>, { ok: true }>["body"]["requests"][number];

/** The requests that wait for a decision, in the server's order: the oldest first. */
export async function readRequests(): Promise<Read<readonly PendingRequest[]>> {
  let result: ApiResult<typeof GET>;
  try {
    result = await createApi()(GET, { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  return result.ok ? { kind: "ok", value: result.body.requests } : { kind: failed(result.status) };
}

export type DecisionProblem = "signedOut" | "forbidden" | "stepUpCancelled" | "enrol" | "locked" | "conflict" | "gone" | "invalid" | "unavailable";
export type Decided = { kind: "decided" } | { kind: DecisionProblem };

async function post(decision: Decision, requestId: string): Promise<Decided> {
  let result: ApiResult<(typeof POST)[Decision]>;
  try {
    result = await createApi()(POST[decision], { params: { requestId }, query: undefined, body: {} });
  } catch {
    return { kind: "unavailable" };
  }
  if (result.ok) return { kind: "decided" };
  switch (result.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "gone" };
    case 409: return { kind: "conflict" };
    // 0 is the client's own check: the request never left.
    case 0: case 400: case 413: case 415: case 422: return { kind: "invalid" };
    default: return { kind: "unavailable" };
  }
}

/**
 * Sends a decision. A 403 may mean the server asks for the second factor, so the account's own state is read:
 * with a code to give, `confirm` asks for it and the decision is sent once more; otherwise the answer names
 * what stands in the way.
 */
export async function decide(
  decision: Decision,
  requestId: string,
  confirm: () => Promise<boolean>,
  port: Pick<SecondFactorPort, "read"> = secondFactorPort(),
): Promise<Decided> {
  const first = await post(decision, requestId);
  if (first.kind !== "forbidden") return first;
  const gate = gateOf(await port.read());
  if (gate === "pass") return first;
  if (gate !== "code") return { kind: gate };
  return (await confirm()) ? post(decision, requestId) : { kind: "stepUpCancelled" };
}
