// NF-NAS-4: the reads of "Zapisnik događaja", all through the client (createApi, browserTransport):
//   evidence.replay.post             the record itself, every page pinned to one head (fetchReplayRecord, the replay's read)
//   teacher.work.get                 the student and the assignment of the work, and whether it is submitted
//   teacher.submission-receipt.get   the signed receipt (readTeacherReceiptOrWithheld, the student's own read and schema check)
//   teacher.submission-receipt-second.get   only after a 503 of the former: the receipt opens with the students' names
//   evidence.log-keys.get            the server's public keys the receipt is checked against
// While the names are not shown the server answers the record itself with 404 (its bytes name the work), so a
// record that is not found is "withheld" when the receipt says so.
// A receipt that cannot be read leaves the record readable: the chain is still recomputed, only the signature is
// then "unavailable". Never throws.
import { browserTransport, createApi, type ApiOptions } from "@/client/api";
import { fetchReplayRecord } from "@/client/replay";
import { isWithheld, readTeacherReceiptOrWithheld } from "@/client/teacher-reads";

import { decodeBase64Url } from "../../../student/evidence/log-crypto";
import type { EventLogRead, PublicKey, ReceiptRead } from "./model";

export type EventLogCall = (documentId: string) => Promise<EventLogRead>;

async function readKeys(options: ApiOptions): Promise<readonly PublicKey[] | null> {
  try {
    const answer = await createApi(options)("evidence.log-keys.get", { params: undefined, query: undefined, body: undefined });
    if (!answer.ok) return null;
    return answer.body.keys.flatMap((k) => {
      const spki = decodeBase64Url(k.keyBase64Url);
      return spki === null ? [] : [{ algorithm: k.algorithm, keyId: k.keyId, keyVersion: k.keyVersion, spki }];
    });
  } catch {
    return null;
  }
}

async function readReceipt(documentId: string, options: ApiOptions): Promise<ReceiptRead> {
  try {
    const call = createApi(options);
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok || work.body.documentId !== documentId) return { kind: "unavailable" };
    const b = work.body;
    if (b.state !== "predano" && b.state !== "nakon_roka") return { kind: "none" };
    const sub = await readTeacherReceiptOrWithheld(
      (id) => call(id === "teacher.submission-receipt-second.get" ? id : "teacher.submission-receipt.get", { params: { assignmentId: b.assignmentId, studentId: b.studentId }, query: undefined, body: undefined }),
      b.assignmentId, b.studentId,
    );
    if (sub.kind === "none" || sub.kind === "ceka") return { kind: "none" };
    if (isWithheld(sub)) return { kind: "withheld" };
    if (sub.kind !== "potvrdeno") return { kind: "unavailable" };
    return { kind: "signed", envelope: sub.receipt, keys: await readKeys(options) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Whether a record that was not found opens with the students' names: then the receipt of the work is withheld too. */
export async function recordWithheld(documentId: string, options: ApiOptions = {}): Promise<boolean> {
  return (await readReceipt(documentId, options)).kind === "withheld";
}

export function eventLogReader(current: () => boolean = () => true, options: ApiOptions = {}): EventLogCall {
  return async (documentId) => {
    if (documentId.length === 0) return { kind: "unavailable" };
    try {
      const record = await fetchReplayRecord(documentId, current, options.fetchImpl ?? browserTransport);
      if (record.kind === "signedOut") return { kind: "signedOut" };
      if (record.kind === "notFound" && await recordWithheld(documentId, options)) return { kind: "withheld" };
      if (record.kind !== "ok") return { kind: "unavailable" };
      const receipt = await readReceipt(documentId, options);
      return { kind: "ready", segments: record.record.segments, head: record.record.head, restores: record.record.restores, receipt };
    } catch {
      return { kind: "unavailable" };
    }
  };
}

export const readEventLog: EventLogCall = (documentId) => eventLogReader()(documentId);
