// PODUDARNOST: the only way of this module to the server, through src/client/work-similarity (createApi and the contract).
import { readSimilarity, startSimilarity, type SimilarityRead, type SimilarityStart } from "../../../../../../src/client/work-similarity";

export interface SimilarityPort {
  read(documentId: string): Promise<SimilarityRead>;
  start(documentId: string): Promise<SimilarityStart>;
}

export const similarityPort: SimilarityPort = {
  read: (documentId) => readSimilarity(documentId),
  start: (documentId) => startSimilarity(documentId),
};
