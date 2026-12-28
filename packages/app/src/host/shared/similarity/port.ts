// PODUDARNOST: the only way of this module to the server, through src/client/work-similarity (createApi and the contract).
import {
  excludeSimilaritySource, readSimilarity, restoreSimilaritySource, startSimilarity,
  type SimilarityExclusionReason, type SimilarityRead, type SimilarityStart,
} from "../../../../../../src/client/work-similarity";
import { outcomeOf, type ActionOutcome } from "../report-exclusions/port";

export interface SimilarityPort {
  read(documentId: string): Promise<SimilarityRead>;
  start(documentId: string): Promise<SimilarityStart>;
  exclude(documentId: string, sourceId: string, reason: SimilarityExclusionReason, text: string): Promise<ActionOutcome>;
  restore(documentId: string, exclusionId: string, text: string): Promise<ActionOutcome>;
}

export const similarityPort: SimilarityPort = {
  read: (documentId) => readSimilarity(documentId),
  start: (documentId) => startSimilarity(documentId),
  // A call that throws may have been written: "unconfirmed", never "failed".
  exclude: (documentId, sourceId, reason, text) =>
    excludeSimilaritySource(documentId, sourceId, reason, text).then((answer) => outcomeOf(answer, 201), () => "unconfirmed"),
  restore: (documentId, exclusionId, text) =>
    restoreSimilaritySource(documentId, exclusionId, text).then((answer) => outcomeOf(answer, 200), () => "unconfirmed"),
};
