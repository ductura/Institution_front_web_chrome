// ARH-G2, tests only: a hand-written stand-in for the generated client. A stub answers loosely on purpose (no headers,
// a malformed body, a status the contract does not list) so a page's handling of a bad answer can be tested; the one
// widening cast lives here, never over createApi() in page code.
import type { ApiOperationId, Input } from "@/client/api";
import type { ApiCall } from "./api-call";

export type LooseReply = { ok: true; status: number; body?: unknown; headers?: unknown } | { ok: false; status: number; code?: string };
type OpsOf<C extends ApiCall<ApiOperationId>> = Extract<Parameters<C>[0], ApiOperationId>;

export const stubCall = <C extends ApiCall<ApiOperationId>>(answer: (id: OpsOf<C>, input: Input<OpsOf<C>>) => Promise<LooseReply>): C => answer as unknown as C;
