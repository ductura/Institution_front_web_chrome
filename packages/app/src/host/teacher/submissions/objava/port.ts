// NF-N-OBRAZ-WEB: the port of "Objavi pripremljeno" over the transport the page gives; an ended session calls `onExpired`.
import { readTargets, type TargetMap } from "../skupno/targets";
import { publishPrepared, type ObjavaCall, type ObjavaOutcome, type Unanswered } from "./contract";

export interface ObjavaPort {
  /** Never throws: an answer that proves nothing is "nepoznato". */
  publish(assignmentId: string, documentIds: readonly string[], expectedSubmissionIds: readonly (string | null)[]): Promise<ObjavaOutcome>;
  /** The current submission of each work; null when the server did not name all of them. */
  targets(assignmentId: string, documentIds: string[], active: () => boolean): Promise<TargetMap | null>;
}

/** The transport of the page (createApi's) answers both calls. */
export type ObjavaTransport = ObjavaCall & Parameters<typeof readTargets>[0];

export function objavaPort(call: ObjavaTransport, onExpired: () => void = () => {}): ObjavaPort {
  const unanswered: Unanswered = { requests: [] };
  return {
    targets: (assignmentId, documentIds, active) => readTargets(call, assignmentId, documentIds, active, onExpired),
    publish: async (assignmentId, documentIds, expectedSubmissionIds) => {
      const outcome = await publishPrepared(call, assignmentId, documentIds, expectedSubmissionIds, unanswered);
      if (outcome.kind === "session-expired") onExpired();
      return outcome;
    },
  };
}
