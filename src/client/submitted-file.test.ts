import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { findSubmittedFile, sha256Hex } from "./submitted-file";

// Invented work and bytes.
const DOCUMENT = "izmisljeni-rad-7";
const BYTES = new TextEncoder().encode("%PDF-1.7 izmišljeno") as Uint8Array<ArrayBuffer>;
const HASH = createHash("sha256").update(BYTES).digest("hex");
const FILE = `GET /api/v1/works/${DOCUMENT}/submitted-files/${HASH}`;
const OWN = `GET /api/v1/works/${DOCUMENT}/versions/6`;
const json = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function asked(answers: Record<string, () => Response>) {
  const sent: string[] = [];
  const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
    const key = `${init?.method ?? "GET"} ${new URL(String(url)).pathname}`;
    sent.push(key);
    expect(init?.body ?? null).toBeNull();
    const answer = answers[key];
    if (!answer) throw new Error(`unexpected ${key}`);
    return answer();
  });
  return { result: await findSubmittedFile(DOCUMENT, BYTES, { baseUrl: "https://ductura.example.invalid", fetchImpl }), sent };
}

describe("R-94: the submitted file", () => {
  it("computes the SHA-256 the server stores", async () => expect(await sha256Hex(BYTES)).toBe(HASH));
  it("keeps another file apart from a work the reader does not see, and reads no text for either", async () => {
    expect(await asked({ [FILE]: json(404, { code: "not_found", reason: "other_file" }) })).toEqual({ result: { kind: "otherFile" }, sent: [FILE] });
    expect(await asked({ [FILE]: json(404, { code: "not_found" }) })).toEqual({ result: { kind: "notFound" }, sent: [FILE] });
    expect((await asked({ [FILE]: json(404, { code: "not_found", reason: "nepoznato" }) })).result).toEqual({ kind: "notFound" });
  });
  it("says when the session ended or the server did not answer", async () => {
    expect((await asked({ [FILE]: json(401, { code: "unauthorized" }) })).result).toEqual({ kind: "signedOut" });
    expect((await asked({ [FILE]: json(503, { code: "unavailable" }) })).result).toEqual({ kind: "unavailable" });
    expect((await asked({})).result).toEqual({ kind: "unavailable" });
    expect((await asked({ [FILE]: json(200, { revision: "6" }) })).result).toEqual({ kind: "unavailable" });
  });
  it("reads the text of exactly the found revision, and nothing else", async () => {
    const { sent, result } = await asked({ [FILE]: json(200, { revision: 6 }), [OWN]: json(503, { code: "unavailable" }) });
    expect(sent).toEqual([FILE, OWN]);
    expect(result).toEqual({ kind: "unavailable" });
  });
});
