import { createApi, type ApiResult } from "@/client/api";

import { gateOf, secondFactorPort, type SecondFactorPort } from "../../auth/second-factor";
import { failed, type Read } from "../../institution/reads";

const GET = "institution.legal-addendum-proposals.get";
const POST = "institution.legal-addendum-decision.post";

/** `proposals` can be read and decided on; `unreadable` are entries whose text the server cannot give. */
export type Waiting = Extract<ApiResult<typeof GET>, { ok: true }>["body"];
export type Proposal = Waiting["proposals"][number];
export type Unreadable = Waiting["unreadable"][number];

type Port = Pick<SecondFactorPort, "read">;
export type StepUpProblem = "stepUpCancelled" | "enrol" | "locked";

/**
 * A 403 may mean the server asks for the second factor, so the account's own state is read: with a code to give,
 * `confirm` asks for it and the call is made once more; otherwise the answer names what stands in the way.
 */
async function withStepUp<T extends { readonly kind: string }>(
  call: () => Promise<T>, refused: T["kind"], confirm: () => Promise<boolean>, port: Port,
): Promise<T | { kind: StepUpProblem }> {
  const first = await call();
  if (first.kind !== refused) return first;
  const gate = gateOf(await port.read());
  if (gate === "pass") return first;
  if (gate !== "code") return { kind: gate };
  return (await confirm()) ? call() : { kind: "stepUpCancelled" };
}

async function list(): Promise<Read<Waiting>> {
  let result: ApiResult<typeof GET>;
  try {
    result = await createApi()(GET, { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  return result.ok ? { kind: "ok", value: result.body } : { kind: failed(result.status) };
}

/** The proposals that wait for a decision, in the server's order: the earliest first. */
export function readProposals(confirm: () => Promise<boolean>, port: Port = secondFactorPort()) {
  return withStepUp(list, "denied", confirm, port);
}

export type DecisionProblem = "signedOut" | "forbidden" | StepUpProblem | "gone" | "invalid" | "unavailable";
export type Decided = { kind: "approved"; inForceAt: string | null } | { kind: "rejected" } | { [P in DecisionProblem]: { kind: P } }[DecisionProblem];

async function post(id: string, approve: boolean): Promise<Decided> {
  let result: ApiResult<typeof POST>;
  try {
    result = await createApi()(POST, { params: { id }, query: undefined, body: { approve } });
  } catch {
    return { kind: "unavailable" };
  }
  if (result.ok) return result.body.status === "approved" ? { kind: "approved", inForceAt: result.body.inForceAt } : { kind: "rejected" };
  switch (result.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "gone" };
    // 0 is a lost connection, unless the client's own check stopped the request before it left.
    case 0: return { kind: result.code === "client_rejected" ? "invalid" : "unavailable" };
    case 400: case 413: case 415: case 422: return { kind: "invalid" };
    default: return { kind: "unavailable" };
  }
}

/** Sends a decision; see `withStepUp` for what a 403 leads to. */
export function decide(
  id: string, approve: boolean, confirm: () => Promise<boolean>, port: Port = secondFactorPort(),
): Promise<Decided> {
  return withStepUp<Decided>(() => post(id, approve), "forbidden", confirm, port);
}
