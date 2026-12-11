// In-memory stand-in for the bulk routes; invented answers only. Every id asked is answered "done" except
// those named in `skip`, which the server skips with the reason of the action.
import type { SkippedReason, SkupnoOutcome, SkupnoRequest } from "./contract";
import type { SkupnoPort } from "./port";

export function fakeSkupnoPort(skip: ReadonlyMap<string, SkippedReason> = new Map(), answer?: SkupnoOutcome): SkupnoPort {
  return {
    send: async (request: SkupnoRequest) => answer ?? {
      kind: "odgovor",
      items: request.ids.map((id) => {
        const reason = skip.get(id);
        return reason === undefined ? { id, outcome: "done" as const } : { id, outcome: "skipped" as const, reason };
      }),
    },
  };
}
