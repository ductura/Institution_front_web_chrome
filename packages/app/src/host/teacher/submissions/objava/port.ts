// NF-N-OBRAZ-WEB: the port of "Objavi pripremljeno" over the transport the page gives; an ended session calls `onExpired`.
import { publishPrepared, type ObjavaCall, type ObjavaOutcome } from "./contract";

export interface ObjavaPort {
  /** Never throws: an answer that proves nothing is "nepoznato". */
  publish(assignmentId: string, documentIds: readonly string[]): Promise<ObjavaOutcome>;
}

export function objavaPort(call: ObjavaCall, onExpired: () => void = () => {}): ObjavaPort {
  return {
    publish: async (assignmentId, documentIds) => {
      const outcome = await publishPrepared(call, assignmentId, documentIds);
      if (outcome.kind === "session-expired") onExpired();
      return outcome;
    },
  };
}
