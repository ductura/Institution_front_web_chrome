// VIZ alat: the fake server of a scenario over the generated contract and its
// vectors. The files are read here (e2e is not an app file), not in test-fakes.
import { readFileSync } from "node:fs";

import { receiptSigner, type CommitRequest } from "../fixtures/signed-commits";
import { vizServer, type Contract, type Opcije, type Scenarij, type Vector } from "../../test-fakes/viz-scenariji";

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;

const OPEN = "/api/v1/evidence/open";
const COMMIT = /^\/api\/v1\/evidence\/commit(?:\/paste)?$/u;

/**
 * The scenario's server. A commit gets a receipt of what was sent, not the contract's fixed vector: the editor rightly
 * refuses a receipt of another revision, and the pictures would then say "Greška" where the real server saves.
 */
export function generatedServer(scenarij: Scenarij, opcije: Opcije = {}, initialHead?: string) {
  const server = vizServer(
    read<Contract>("../../../../src/client/migration-contracts.generated.json"),
    read<Vector[]>("../../../../src/client/migration-contract-vectors.generated.json"),
    scenarij,
    opcije,
  );
  const signer = receiptSigner();
  const answer: typeof server.answer = (role, method, pathname, requestBody) => {
    const result = server.answer(role, method, pathname, requestBody);
    if (result === "hang" || method.toUpperCase() !== "POST" || result.status !== 200 || result.body === undefined) return result;
    if (pathname === OPEN) {
      const opened = JSON.parse(result.body) as Parameters<typeof signer.open>[0];
      // A replay fixture starts from its recorded first segment, not the vector’s placeholder hash.
      if (initialHead !== undefined) opened.headSegmentHash = initialHead;
      return Array.isArray(opened.receiptKeys) ? { ...result, body: JSON.stringify(signer.open(opened)) } : result;
    }
    if (!COMMIT.test(pathname) || !requestBody) return result;
    const sent = JSON.parse(requestBody) as CommitRequest;
    return Array.isArray(sent.segments) && sent.segments.length > 0 ? { ...result, body: JSON.stringify(signer.commit(sent)) } : result;
  };
  return { ...server, answer };
}
