// PRIKAZ-RADA-WEB: the two reads of the facts column, through the ports N-10 already uses (src/client):
//   work.versions.get          saved versions (Put teksta)
//   work.origin-thresholds-second.get one label per origin kind (Nastanak teksta, P-1 rule 12)
import { readTimeMachineVersions } from "../../../../../../src/client/time-machine";
import type { ThresholdsOutcome } from "../n10/model";
import { readOriginThresholds } from "../n10/port";

export type PathRead = { readonly kind: "ready"; readonly count: number; readonly last: string | null } | { readonly kind: "unavailable" };
export type FactsRead = { readonly path: PathRead; readonly origin: ThresholdsOutcome };

/** Both reads together; never throws. Nothing is sent once the session has ended. */
export async function readFacts(documentId: string, current: () => boolean): Promise<FactsRead> {
  const [versions, origin] = await Promise.all([
    current() ? readTimeMachineVersions(documentId).catch(() => ({ kind: "unavailable" as const })) : Promise.resolve({ kind: "signedOut" as const }),
    readOriginThresholds(documentId, current),
  ]);
  const path: PathRead = versions.kind !== "ready" ? { kind: "unavailable" }
    : { kind: "ready", count: versions.versions.length,
      last: versions.versions.reduce<string | null>((m, v) => (m === null || v.savedMinute > m ? v.savedMinute : m), null) };
  return { path, origin };
}
