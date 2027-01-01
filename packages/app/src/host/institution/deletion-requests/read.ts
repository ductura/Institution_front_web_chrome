import { createApi, type ApiResult } from "@/client/api";

import { secondFactorPort } from "../../auth/second-factor";
import { withStepUp, type StepUpPort, type StepUpProblem } from "../../auth/with-step-up";
import { failed, invalidInput, type Read } from "../reads";
import { settleWrite } from "../../shared/actions/write-outcome";

const GET = "institution.deletion-requests.get";
const POST = {
  approve: "institution.deletion-request-approve.post",
  reject: "institution.deletion-request-reject.post",
} as const;

export type Decision = keyof typeof POST;
export type PendingRequest = Extract<ApiResult<typeof GET>, { ok: true }>["body"]["requests"][number];

export type { StepUpProblem };

async function list(): Promise<Read<readonly PendingRequest[]>> {
  let result: ApiResult<typeof GET>;
  try {
    result = await createApi()(GET, { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  return result.ok ? { kind: "ok", value: result.body.requests } : { kind: failed(result.status) };
}

/** The requests that wait for a decision, in the server's order: the oldest first. */
export function readRequests(confirm: () => Promise<boolean>, port: StepUpPort = secondFactorPort()) {
  return withStepUp(list, "denied", confirm, port);
}

export type DecisionProblem = "signedOut" | "forbidden" | StepUpProblem | "conflict" | "gone" | "invalid" | "unavailable";
export type Decided = { kind: "decided" } | { kind: DecisionProblem; reason?: string };

async function post(decision: Decision, requestId: string): Promise<Decided> {
  const outcome = await settleWrite(() => createApi()(POST[decision], { params: { requestId }, query: undefined, body: {} }));
  if (outcome.kind === "done") return { kind: "decided" };
  if (outcome.kind === "unconfirmed") return { kind: "unavailable" };
  switch (outcome.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden", ...(outcome.reason === undefined ? {} : { reason: outcome.reason }) };
    case 404: return { kind: "gone" };
    case 409: return { kind: "conflict" };
    default: return { kind: invalidInput(outcome.status) ? "invalid" : "unavailable" };
  }
}

/** Sends a decision; see `withStepUp` for what a 403 leads to. */
export function decide(
  decision: Decision, requestId: string, confirm: () => Promise<boolean>, port: StepUpPort = secondFactorPort(),
): Promise<Decided> {
  return withStepUp<Decided>(() => post(decision, requestId), "forbidden", confirm, port);
}
