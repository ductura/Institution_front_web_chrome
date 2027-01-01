import { openWork } from "./evidence-ingest";
import { startWorkCall, type StartWorkTransport } from "./student-work";

/**
 * The assignment start endpoint defaults to v4 when no work exists. Let evidence.open
 * choose the initial version first. Only after a confirmed opening may the idempotent
 * start endpoint read the language and rules for the same assignment. Never retry a
 * refused or lost opening through the legacy creation path. startWorkOnce coalesces
 * the whole operation, including the metadata read.
 */
export function startTextWorkCall(open = openWork, metadata = startWorkCall()): StartWorkTransport {
  return async (assignmentId) => {
    const result = await open(assignmentId, undefined, { start: true });
    switch (result.status) {
      case "opened": return metadata(assignmentId);
      case "unauthenticated": return { ok: false, status: 401, code: "unauthenticated" };
      case "not_found": return { ok: false, status: 404, code: "not_found" };
      case "not_accepting": return { ok: false, status: 409, code: "conflict" };
      default: return { ok: false, status: 0, code: "unexpected" };
    }
  };
}
