import { browserTransport } from "@/client/api";
import { readEarlierReceipt, type HistoryScope } from "@/client/replay-record/earlier-receipt";
import { receiptLookupFor } from "@/client/replay-record/submitted-replay";
import type { SubmissionReceipt } from "@/client/submission";
import { isWithheld } from "@/client/teacher-reads";
import { readTeacherWorkReceipt } from "@/client/teacher-work";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { readSubmittedWork } from "../editor/mentor/work-state/submitted-work-read";

type Answer = "same" | "denied" | "unavailable";

/** Confirm the precise receipt, not the live document. Reuse the initial role's
 * reads, including history only when the requested revision now precedes it. */
export async function recheckReceipt(
  lookup: NonNullable<ReturnType<typeof receiptLookupFor>>, revision: number, current: () => boolean,
): Promise<Answer> {
  const { role, assignmentId, documentId, scopeDigest, receiptDigest } = lookup;
  // Some readers intentionally collapse a refusal and a transport error. Keep
  // explicit denials distinct without treating loss of connectivity as one.
  let denied = false;
  const fetchImpl: typeof browserTransport = async (input, init) => {
    if (!current() || denied) throw new Error("Inactive receipt check");
    const result = await browserTransport(input, { ...init, cache: "no-store" });
    denied = [401, 403, 404].includes(result.status);
    return result;
  };
  const failed = (): Answer => denied ? "denied" : "unavailable";
  try {
    if (!current()) return "unavailable";
    let receipt: SubmissionReceipt;
    let scope: HistoryScope;
    if (role === "teacher") {
      const work = await readTeacherWorkReceipt(documentId, current, { fetchImpl });
      if (work.kind === "signedOut" || work.kind === "notFound") return "denied";
      if (work.kind !== "ready") return failed();
      if (isWithheld(work.submission) || work.submission.kind === "none") return "denied";
      if (work.submission.kind !== "potvrdeno" || (work.state !== "predano" && work.state !== "nakon_roka")) return failed();
      scope = { role, assignmentId: work.assignmentId, studentId: work.studentId };
      receipt = work.submission.receipt;
    } else {
      const result = await readSubmittedWork(assignmentId, { fetchImpl });
      if (result.kind === "session-expired" || result.kind === "none" ||
        (result.kind === "greska" && result.code === "not_found")) return "denied";
      if (result.kind !== "potvrdeno") return failed();
      scope = { role, assignmentId };
      receipt = result.receipt;
    }
    if (!current() || denied || await sha256WebCrypto(canonicalizeJcs(receipt.payload)) !== receipt.payloadDigestSha256) return failed();
    if (receipt.payload.documentId !== documentId || receipt.payload.assignmentId !== assignmentId ||
        receipt.payload.revision < revision || await sha256WebCrypto(canonicalizeJcs(scope)) !== scopeDigest) return "denied";
    if (!current()) return failed();
    if (receipt.payload.revision > revision) {
      const earlier = await readEarlierReceipt(documentId, revision, scope, { fetchImpl }, () => { denied = true; });
      if (earlier.kind === "signedOut") return "denied";
      if (earlier.kind !== "ready") return failed();
      receipt = earlier.receipt;
      if (await sha256WebCrypto(canonicalizeJcs(receipt.payload)) !== receipt.payloadDigestSha256) return failed();
    }
    if (!current() || denied) return failed();
    return receipt.payloadDigestSha256 === receiptDigest ? "same" : "denied";
  } catch {
    return failed();
  }
}
