import { describe, expect, it } from "vitest";

import { REVISION_ZERO_JCS, REVISION_ZERO_SHA256 } from "../../../../../editor-core/src/document/document/revision-zero";
import { readVersionedDocument } from "./reader";

const submission = { "ductus-live-state": "submitted", "ductus-live-revision": "3", "ductus-live-attempt": "1" };
const ID = "izmisljeni-rad-1";
const reply = (status: number, body: string | null = null, etag?: string) => {
  const sent = body ?? (status >= 400 ? JSON.stringify({ error: "invented" }) : null);
  return (async () => new Response(sent, {
    status,
    headers: { ...(status === 200 ? submission : {}), ...(sent === null ? {} : { "content-type": "application/json" }), ...(etag === undefined ? {} : { etag: `"${etag}"` }) },
  })) as unknown as typeof fetch;
};
const read = (f: typeof fetch) => readVersionedDocument(ID, f, "https://ductura.test");

describe("readVersionedDocument", () => {
  it.each([[204, "empty"], [401, "signedOut"], [404, "notFound"], [403, "notFound"], [500, "unavailable"]])("maps %i", async (status, kind) => {
    expect(await read(reply(status))).toEqual({ kind });
  });
  it("accepts exact JCS whose hash is the ETag", async () => {
    expect(await read(reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256))).toMatchObject({ kind: "document" });
  });
  it("verifies the document even when a proxy marks the digest weak", async () => {
    const compressed = (hash: string): typeof fetch => async () => new Response(REVISION_ZERO_JCS, {
      headers: { "content-type": "application/json", etag: `W/"${hash}"`, ...submission },
    });
    expect(await read(compressed(REVISION_ZERO_SHA256))).toMatchObject({ kind: "document" });
    expect(await read(compressed("0".repeat(64)))).toEqual({ kind: "unavailable" });
  });
  it("refuses bytes whose hash is not the ETag", async () => {
    expect(await read(reply(200, REVISION_ZERO_JCS, "0".repeat(64)))).toEqual({ kind: "unavailable" });
  });
  it("is unavailable when the transport throws", async () => {
    expect(await read((async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toEqual({ kind: "unavailable" });
  });
});
