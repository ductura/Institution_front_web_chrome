// E12: the sources come from the text the server holds, and only when it hashes to what the server named. Invented only.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readWorkSources } from "./read-sources";

const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
const SOURCE = "33333333-3333-4333-8333-333333333333";
const DOCUMENT = Buffer.from(JSON.stringify({
  schemaVersion: 3,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Ogledni", given: "Autor" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledna naklada" }],
  nodes: [{ id: "9c4f3e82-7d5a-4b01-86e3-f28a1b0d4c57", type: "paragraph", children: [{ type: "text", text: "Ogledna tvrdnja", marks: [] }, { type: "citation", sourceId: SOURCE, locator: "9" }] }],
}));
const HASH = createHash("sha256").update(DOCUMENT).digest("hex");

describe("the sources of the text the server holds", () => {
  const call = (status: number, body: unknown) => createApi({ baseUrl: "https://ductura.example.invalid", protocol: "1",
    fetchImpl: async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }) });
  const work = (documentHash: string) => ({
    status: "opened", documentId: "22222222-2222-4222-8222-222222222222", evidenceProfileId: "profil-izmisljeni", currentRevision: 2,
    documentHash, headSegmentHash: null, lastSequenceTo: 0, document: DOCUMENT.toString("base64"), receiptKeys: [], submitted: false,
  });

  it("gives the sources with the places that cite them", async () => {
    expect(await readWorkSources(ASSIGNMENT, call(200, work(HASH)))).toMatchObject({
      kind: "ready", sources: [{ id: SOURCE, title: "Ogledna knjiga" }], places: [{ sourceId: SOURCE, page: "9" }],
    });
  });

  it("uses no text that does not hash to what the server named, and names an expired session", async () => {
    expect(await readWorkSources(ASSIGNMENT, call(200, work("0".repeat(64))))).toEqual({ kind: "unavailable" });
    expect(await readWorkSources(ASSIGNMENT, call(401, { status: "unauthenticated" }))).toEqual({ kind: "signedOut" });
  });
});
