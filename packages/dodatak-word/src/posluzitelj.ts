// PROC-DODATAK-WORD: the two routes of the add-in (addin-link-v1), through the generated client only.
// addin.pair.post turns the code into a token; addin.records.post sends a snapshot with that token. A refusal is
// never read as success, and a broken connection is "waiting", never "sent".
import type { createApi } from "../../../src/client/api";

export type Call = ReturnType<typeof createApi>;

export type PairOutcome =
  | { readonly kind: "paired"; readonly token: string; readonly linkId: string; readonly assignmentId: string }
  /** Unknown, expired, used or revoked code: the server answers one 404 for all of them. */
  | { readonly kind: "wrongCode" }
  /** 503, a timeout, a broken connection, an answer outside the contract. */
  | { readonly kind: "unavailable" };

export type SendOutcome =
  | { readonly kind: "sent"; readonly recordId: string; readonly receivedAt: string }
  /** 401: the link was ended in Ductura (or the token is no longer live). */
  | { readonly kind: "revoked" }
  /** 429: another snapshot of this link inside 10 s. */
  | { readonly kind: "tooSoon" }
  /** 413 or 422: the server cannot hold this text; sending it again would not help. */
  | { readonly kind: "refused" }
  | { readonly kind: "unavailable" };

async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}

export async function pair(call: Call, code: string): Promise<PairOutcome> {
  const r = await attempt(() => call("addin.pair.post", { params: undefined, query: undefined, body: { code, application: "word" } }));
  if (r === null) return { kind: "unavailable" };
  if (r.ok) {
    // A token of the other application would be a server fault; it is not kept.
    if (r.body.source !== "addin_word") return { kind: "unavailable" };
    return { kind: "paired", token: r.body.token, linkId: r.body.linkId, assignmentId: r.body.assignmentId };
  }
  if (r.status === 404 || r.code === "not_found" || r.code === "invalid_input") return { kind: "wrongCode" };
  return { kind: "unavailable" };
}

export async function sendSnapshot(call: Call, text: string, trigger: "interval" | "save"): Promise<SendOutcome> {
  const r = await attempt(() => call("addin.records.post", { params: undefined, query: undefined, body: { kind: "snapshot", trigger, text } }));
  if (r === null) return { kind: "unavailable" };
  if (r.ok) return { kind: "sent", recordId: r.body.recordId, receivedAt: r.body.receivedAt };
  if (r.status === 401 || r.code === "unauthorized") return { kind: "revoked" };
  if (r.status === 429 || r.code === "too_many_attempts") return { kind: "tooSoon" };
  if (r.status === 413 || r.status === 422 || r.code === "body_too_large" || r.code === "invalid_input") return { kind: "refused" };
  return { kind: "unavailable" };
}
