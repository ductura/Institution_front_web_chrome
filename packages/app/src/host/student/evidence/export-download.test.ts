import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { readEvidenceExport, type Transport } from "./export-download";
import { exportFixture } from "./export.fixture";
import { sha256Hex } from "./log-crypto";

// NF-S-EVID-IZVOZ-WEB: the download of student.evidence-export.get, read against the contract's own vectors (invented data).
type Vector = { route: string; name: string; request: { params: { documentId: string } }; response: { status: number; headers?: Record<string, string> } };
const vectors = (JSON.parse(
  readFileSync(new URL("../../../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8"),
) as Vector[]).filter((v) => v.route === "student.evidence-export.get");
const vector = (name: string) => {
  const found = vectors.find((v) => v.name === name);
  if (!found) throw new Error(`no vector ${name}`);
  return found;
};

// The page's own origin: the request stays on it.
vi.stubGlobal("location", new URL("https://ductura.invalid/aplikacija/"));

function recording(answer: () => Response) {
  const seen: { url: string; init: RequestInit | undefined }[] = [];
  const transport: Transport = async (input, init) => { seen.push({ url: String(input), init }); return answer(); };
  return { transport, seen };
}

async function zipAnswer(over: Record<string, string | null> = {}) {
  const { zip } = await exportFixture();
  const headers: Record<string, string> = { ...vector("zip").response.headers, "content-type": "application/zip", "x-content-sha256": await sha256Hex(zip) };
  for (const [name, value] of Object.entries(over)) {
    if (value === null) delete headers[name];
    else headers[name] = value;
  }
  return { zip, response: () => new Response(zip.slice(), { status: 200, headers }) };
}

describe("readEvidenceExport", () => {
  it("asks one same-origin GET on the contract's path for the work", async () => {
    const { response } = await zipAnswer();
    const { transport, seen } = recording(response);
    await readEvidenceExport(transport, "rad/ä 1");
    expect(seen).toHaveLength(1);
    expect(new URL(seen[0]!.url).pathname).toBe("/api/v1/student/works/rad%2F%C3%A4%201/evidence-export");
    expect(seen[0]!.init).toMatchObject({ method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error" });
  });

  it("gives the bytes when their SHA-256 is the one the server named", async () => {
    const { zip, response } = await zipAnswer();
    const result = await readEvidenceExport(recording(response).transport, vector("zip").request.params.documentId);
    expect(result).toEqual({ kind: "ready", bytes: zip, sha256: await sha256Hex(zip) });
  });

  it("refuses bytes under another fingerprint, and an answer with none", async () => {
    const other = await zipAnswer({ "x-content-sha256": "0".repeat(64) });
    expect(await readEvidenceExport(recording(other.response).transport, "rad")).toEqual({ kind: "mismatch" });
    // The contract's own vector names a fingerprint of other bytes.
    const vectorSha = await zipAnswer({ "x-content-sha256": vector("zip").response.headers!["x-content-sha256"]! });
    expect(await readEvidenceExport(recording(vectorSha.response).transport, "rad")).toEqual({ kind: "mismatch" });
    const odds: Record<string, string | null>[] = [{ "x-content-sha256": null }, { "x-content-sha256": "ABC" }, { "content-type": "application/json" }];
    for (const odd of odds) {
      const answer = await zipAnswer(odd);
      expect(await readEvidenceExport(recording(answer.response).transport, "rad")).toEqual({ kind: "unavailable" });
    }
    const notZip = recording(() => new Response("nije zip", { status: 200, headers: { "content-type": "application/zip", "x-content-sha256": "a".repeat(64) } }));
    expect(await readEvidenceExport(notZip.transport, "rad")).toEqual({ kind: "unavailable" });
  });

  it("maps the contract's errors; another student's work and a teacher's are the same not-found", async () => {
    const cases: [string, string][] = [["no-session", "signed-out"], ["cross-site", "forbidden"], ["another-students-work", "not-found"], ["teacher-of-the-work", "not-found"], ["unavailable", "unavailable"]];
    for (const [name, kind] of cases) {
      const { status } = vector(name).response;
      const { transport } = recording(() => new Response(JSON.stringify({ code: "x" }), { status, headers: { "content-type": "application/json" } }));
      expect(await readEvidenceExport(transport, "rad")).toEqual({ kind });
    }
  });

  it("reads a lost connection as unavailable and a document id the contract refuses as not-found, without asking", async () => {
    const thrown: Transport = async () => { throw new TypeError("network"); };
    expect(await readEvidenceExport(thrown, "rad")).toEqual({ kind: "unavailable" });
    const { transport, seen } = recording(() => new Response(null, { status: 500 }));
    expect(await readEvidenceExport(transport, "")).toEqual({ kind: "not-found" });
    expect(await readEvidenceExport(transport, "x".repeat(257))).toEqual({ kind: "not-found" });
    expect(seen).toHaveLength(0);
  });
});
