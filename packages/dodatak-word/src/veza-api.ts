// PROC-DODATAK-WORD: the client of the pane. The pane is served from Ductura's own origin (addin-link-v1,
// "Provjera izvora"), so the generated client talks to the same origin. The token goes only in the
// Authorization header of addin.records.post, to that origin; the client never follows a redirect.
import { browserTransport, createApi } from "../../../src/client/api";

import type { Call } from "./posluzitelj";

/** The client for addin.pair.post: no token, no cookie of its own. */
export function pairingCall(): Call {
  return createApi();
}

/** The client for addin.records.post of one link. */
export function linkCall(token: string): Call {
  return createApi({
    fetchImpl: (input, init) => browserTransport(input, {
      ...init,
      headers: { ...(init?.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` },
    }),
  });
}
