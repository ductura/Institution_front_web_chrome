import { sameSubmission, type Insertion, type ReceiptPin } from "@/client/replay-record/checked-insertions";
import { readReceiptReplay } from "@/components/replay/receipt-read";
import { pinReplay, replayLink } from "../../shared/replay-entry/entry";

type Viewer = "student" | "teacher";
type Base = "" | "/aplikacija";

function factLinks(receipt: ReceiptPin, facts: readonly Insertion[], role: Viewer, base: Base) {
  const { documentId, assignmentId, revision } = receipt.payload;
  const work = role === "teacher" ? "/nastavnik/rad/" + encodeURIComponent(documentId)
    : "/student/radni-prostor/" + encodeURIComponent(assignmentId);
  const path = base + work + "/reprodukcija";
  return facts.map(fact => {
    const link = replayLink(path, role === "teacher" ? "summary" : "submission", { kind: "step", index: fact.step });
    return { ...fact, href: pinReplay(link, revision) };
  });
}

/** One read in place of the ordinary submitted replay. No separate history or
 * evidence request. Abort the view on close or scope change. */
export async function readConversationReplay(active: () => ReceiptPin | null, role: Viewer, base: Base, signal: AbortSignal) {
  if (signal.aborted || (base !== "" && base !== "/aplikacija") || (role !== "teacher" && role !== "student")) return null;
  const receipt = active();
  if (!receipt || !sameSubmission(receipt, receipt)) return null;
  const { documentId, assignmentId, revision, submissionId, evidenceHeadSegmentHash, evidenceRecord, artifactSha256 } = receipt.payload;
  const pin = {
    payload: { documentId, assignmentId, revision, submissionId, evidenceHeadSegmentHash, evidenceRecord, artifactSha256 },
    payloadDigestSha256: receipt.payloadDigestSha256,
  };
  let expired = false;
  const current = () => {
    if (signal.aborted || expired) return false;
    const now = active();
    if (!now || !sameSubmission(pin, now)) expired = true;
    return !expired;
  };
  const scope = role === "teacher" ? { role } as const : { role, assignmentId } as const;
  let facts: readonly Insertion[] = [];
  const replay = await readReceiptReplay(documentId, revision, scope, current, undefined, undefined, {
    receipt: pin, accept(items) { facts = items; },
  });
  return {
    boundTo: (view: AbortSignal) => view === signal,
    get replay() { return current() ? replay : { kind: "signedOut" } as const; },
    links: () => replay.kind === "ok" && current() ? factLinks(pin, facts, role, base) : [],
  };
}
