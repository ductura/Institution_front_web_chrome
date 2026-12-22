// NF-N-SKUPNO-WEB: the port of the bulk actions over the transport the page gives (createApi's, through
// src/client). No network primitive here; the transport is passed in.
import { readTargets, type TargetMap } from "./targets";
import { sendSkupno, type SkupnoCall, type SkupnoOutcome, type SkupnoRequest } from "./contract";

export interface SkupnoPort {
  targets?(assignmentId: string, ids: string[], active: () => boolean): Promise<TargetMap | null>;
  /** Never throws: an answer that proves nothing is "nepoznato". */
  send(request: SkupnoRequest): Promise<SkupnoOutcome>;
}

/** The port over a transport; an ended session calls `onExpired` once per request that found it. */
export function skupnoPort(call: SkupnoCall, onExpired: () => void = () => {}): SkupnoPort {
  return {
    targets: (assignmentId, ids, active) => readTargets(call, assignmentId, ids, active, onExpired),
    send: async (request) => {
      const outcome = await sendSkupno(call, request);
      if (outcome.kind === "session-expired") onExpired();
      return outcome;
    },
  };
}
