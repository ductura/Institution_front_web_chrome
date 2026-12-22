import { createApi, type ApiResult } from "@/client/api";

import { gateOf, secondFactorPort, type SecondFactorPort } from "../../auth/second-factor";
import { failed, type Read } from "../../institution/reads";
import type { Proposal } from "./model";

const GET = "institution.legal-addendum.get";
const POST = "institution.legal-addendum.post";

export type Addendum = Extract<ApiResult<typeof GET>, { ok: true }>["body"];
export type AddendumVersion = Addendum["versions"][number];

export async function readAddendum(): Promise<Read<Addendum>> {
  let result: ApiResult<typeof GET>;
  try {
    result = await createApi()(GET, { params: undefined, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  return result.ok ? { kind: "ok", value: result.body } : { kind: failed(result.status) };
}

export type SendProblem = "signedOut" | "forbidden" | "stepUpCancelled" | "enrol" | "locked" | "conflict" | "invalid" | "unavailable";
export type Sent = { kind: "sent"; version: number } | { kind: SendProblem };

async function post(body: Proposal): Promise<Sent> {
  let result: ApiResult<typeof POST>;
  try {
    result = await createApi()(POST, { params: undefined, query: undefined, body });
  } catch {
    return { kind: "unavailable" };
  }
  if (result.ok) return { kind: "sent", version: result.body.version };
  switch (result.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 409: return { kind: "conflict" };
    // 0 is an answer that could not be read, unless the client's own check stopped the request before it left.
    case 0: return { kind: result.code === "client_rejected" ? "invalid" : "unavailable" };
    case 400: case 413: case 415: case 422: return { kind: "invalid" };
    default: return { kind: "unavailable" };
  }
}

/**
 * Sends a proposal. A 403 may mean the server asks for the second factor (the client does not carry the
 * reason), so the account's own state is read: with a code to give, `confirm` asks for it and the
 * proposal is sent once more; otherwise the answer names what stands in the way.
 */
export async function sendProposal(
  proposal: Proposal,
  confirm: () => Promise<boolean>,
  port: Pick<SecondFactorPort, "read"> = secondFactorPort(),
): Promise<Sent> {
  const first = await post(proposal);
  if (first.kind !== "forbidden") return first;
  const gate = gateOf(await port.read());
  if (gate === "pass") return first;
  if (gate !== "code") return { kind: gate };
  return (await confirm()) ? post(proposal) : { kind: "stepUpCancelled" };
}
