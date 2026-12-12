import { createApi } from "../../../../../../src/client/api.ts";

import { parseDoi, type LookedUp } from "./model";

type Call = ReturnType<typeof createApi>;

export type DoiLookup = { status: "found"; source: LookedUp; doi: string } | { status: "not_found" | "invalid" | "limited" | "unavailable" | "offline" };

/**
 * The DOI lookup over the server's `sources.lookup.post` (only the identifier leaves the browser). 422 is an
 * identifier the server does not take, 429 asks to wait, 503 and 408 are unavailable, a rejected request is offline.
 */
export async function lookUpDoi(text: string, call: Call = createApi()): Promise<DoiLookup> {
  const doi = parseDoi(text);
  if (doi === null) return { status: "invalid" };
  let result: Awaited<ReturnType<Call>>;
  try {
    result = await call("sources.lookup.post", { params: undefined, query: undefined, body: { kind: "doi", identifier: doi } });
  } catch {
    return { status: "offline" };
  }
  if (!result.ok) {
    if (result.status === 422 || result.status === 400) return { status: "invalid" };
    if (result.status === 429) return { status: "limited" };
    return { status: "unavailable" };
  }
  const source = result.body.source as LookedUp | null;
  return source === null ? { status: "not_found" } : { status: "found", source, doi };
}
