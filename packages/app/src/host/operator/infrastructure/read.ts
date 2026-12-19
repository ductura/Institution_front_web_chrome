import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const OPERATION = "infrastructure.metrics.get";

/** The body of infrastructure.metrics.get, as the contract has it: no host name, address or person is in it. */
export type InfrastructureMetrics = Extract<ApiResult<typeof OPERATION>, { ok: true }>["body"];
export type InfrastructureRange = InfrastructureMetrics["range"];
export type ConnectionState = InfrastructureMetrics["connections"]["mainDatabase"];

type InfrastructureRead =
  | { kind: "ready"; data: InfrastructureMetrics }
  | { kind: "denied" | "unavailable" };

export type InfrastructureState = InfrastructureRead | { kind: "loading" };

/**
 * The measures of the board, read through the shared client in every build. A refusal says so, and
 * anything else that is not the contract's answer says the measures are not available; no number is
 * ever drawn that the server did not send.
 */
export async function readInfrastructure(range: InfrastructureRange, options?: ApiOptions): Promise<InfrastructureRead> {
  try {
    const answer = await createApi(options)(OPERATION, { params: undefined, query: { range }, body: undefined });
    if (answer.ok) return { kind: "ready", data: answer.body };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
