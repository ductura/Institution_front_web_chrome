// LIT-PROVJERA-POSTOJANJA-LOGIKA: one read of citations.verify-existence.get (LIT-PROVJERA-POSTOJANJA-SRV). The server
// asks Crossref and answers in the shape of Lekta's ExistenceResult; the browser only carries the answer over. Any
// failure (a refused query, the server or Crossref unavailable, an answer outside the contract) reads as
// "unavailable", which the model shows as "not checked", never as "not found".
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import type { createApi } from "../../../../../../../src/client/api.ts";
import { matchesSchema, type Schema } from "../../../../../../../src/client/schema-check";

import type { ExistenceQuery } from "./query";

export type ExistenceCall = ReturnType<typeof createApi>;

export type Verdict = "found" | "weak" | "not-found" | "not-indexed";
export type Retraction = { readonly kind: "retracted" | "partial" | "concern"; readonly source: string; readonly noticeDoi: string; readonly date: string };
export type ExistenceAnswer = { readonly verdict: Verdict; readonly matchedTitle?: string; readonly retraction?: Retraction };

export type ExistenceRead =
  | ({ readonly kind: "answer" } & ExistenceAnswer)
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const ANSWER = migrationContracts["citations.verify-existence.get"].responses["200"].content["application/json"].schema as Schema;

export async function readExistence(call: ExistenceCall, query: ExistenceQuery): Promise<ExistenceRead> {
  try {
    const r = await call("citations.verify-existence.get", { params: undefined, query: { ...query }, body: undefined });
    if (!r.ok) return r.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    if (r.status !== 200 || !matchesSchema(ANSWER, r.body)) return { kind: "unavailable" };
    const { verdict, matchedTitle, retraction } = r.body;
    return { kind: "answer", verdict, ...(matchedTitle ? { matchedTitle } : {}), ...(retraction ? { retraction } : {}) };
  } catch {
    return { kind: "unavailable" };
  }
}
