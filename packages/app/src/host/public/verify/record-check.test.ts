// R-25: the check runs on a record the server's own builder wrote (record.fixture.zip: buildPortableRecord over the
// invented data of Institution_server test-support/portable-record, signed with the public RFC 8032 test key), so the
// browser and the server are held to the same bytes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms";
import { readStoredZip } from "../../student/evidence/export-zip";
import { sha256Hex } from "../../student/evidence/log-crypto";
import { writeStoredZip } from "../../teacher/merlin/compat";
import { checkPortableRecord, compareWithInstitution, MAX_RECORD_ZIP_BYTES, type RecordFacts } from "./record-check";
import { recordCheckText } from "./record-messages.hr";

const RECORD = new Uint8Array(readFileSync(join(import.meta.dirname, "record.fixture.zip")));
const FACTS: RecordFacts = {
  submissionId: "c4a1e9d2-7b3f-4a65-8e0c-1f2d3b4c5a69",
  artifactSha256: await sha256Hex(readStoredZip(RECORD)!.get("rad.json")!),
  requestedAt: "2026-11-20T10:58:00.123456Z",
  signedAt: "2026-11-20T10:59:00.654321Z",
  keyLabel: "06e3fd8fda29bb60",
  dailyRoot: false,
};
const encode = (value: unknown) => new TextEncoder().encode(canonicalizeJcs(value as never));
type Json = Record<string, unknown>;

/** The record packed again after `change`, with a manifest that again agrees with every file. */
async function repack(change: (files: Map<string, Uint8Array>, json: (name: string) => Json) => void, manifestChange: Json = {}) {
  const files = new Map(readStoredZip(RECORD)!);
  const json = (name: string) => JSON.parse(new TextDecoder().decode(files.get(name)!)) as Json;
  const manifest = json("manifest.json");
  files.delete("manifest.json");
  change(files, json);
  const names = [...files.keys()].sort();
  const lines = await Promise.all(names.map(async (name) => ({ name, sha256: await sha256Hex(files.get(name)!), bytes: files.get(name)!.byteLength })));
  files.set("manifest.json", encode({ ...manifest, files: lines, ...manifestChange }));
  return writeStoredZip(["manifest.json", ...names].map((name) => ({ name, data: files.get(name)! })));
}

describe("checkPortableRecord", () => {
  it("holds for the record the server wrote", async () => {
    expect(await checkPortableRecord(RECORD)).toEqual({ kind: "verified", ...FACTS });
  });

  it("refuses the record after a change of any single byte", async () => {
    const accepted: number[] = [];
    for (let i = 0; i < RECORD.byteLength; i += 1) {
      const changed = RECORD.slice();
      changed[i]! ^= 0x01;
      if ((await checkPortableRecord(changed)).kind === "verified") accepted.push(i);
    }
    expect(accepted).toEqual([]);
  }, 120_000);

  it("refuses a cut, an extended and an oversized file", async () => {
    expect(await checkPortableRecord(RECORD.slice(0, -1))).toEqual({ kind: "notRecord" });
    expect(await checkPortableRecord(new Uint8Array([...RECORD, 0]))).toEqual({ kind: "notRecord" });
    expect(await checkPortableRecord(new Uint8Array(MAX_RECORD_ZIP_BYTES + 1))).toEqual({ kind: "notRecord" });
    expect(await checkPortableRecord(new Uint8Array())).toEqual({ kind: "notRecord" });
  });

  it("names the part when the manifest was made to agree with a changed file", async () => {
    const text = await repack((files) => { files.set("rad.json", encode({ content: [], schemaVersion: 2 })); });
    expect(await checkPortableRecord(text)).toEqual({ kind: "problem", part: "text" });
    const receipt = await repack((files, json) => {
      const r = json("potvrda.json");
      files.set("potvrda.json", encode({ ...r, payload: { ...(r.payload as Json), afterDeadline: true } }));
    });
    expect(await checkPortableRecord(receipt)).toEqual({ kind: "problem", part: "receipt" });
  });

  it.each([
    ["revoked", { revokedAt: "2026-11-20T00:00:00.000000Z" }],
    ["valid only later", { validFrom: "2026-11-21T00:00:00.000Z" }],
    ["valid only before", { validTo: "2026-11-20T10:59:00.000Z" }],
    ["of another purpose", { purpose: "checkpoint" }],
    ["of another domain", { evidenceDomainId: "00000000-0000-4000-8000-000000000000" }],
  ])("refuses a receipt whose key is %s", async (_, change) => {
    const zip = await repack((files, json) => { files.set("kljuc-potvrde.json", encode({ ...json("kljuc-potvrde.json"), ...change })); });
    expect(await checkPortableRecord(zip)).toEqual({ kind: "problem", part: "receipt" });
  });

  it("refuses a listed file that is changed, a missing file and an unknown one", async () => {
    const files = [...readStoredZip(RECORD)!].map(([name, data]) => ({ name, data }));
    const pdf = files.map((f) => (f.name.endsWith(".pdf") ? { ...f, data: new Uint8Array([...f.data, 10]) } : f));
    expect(await checkPortableRecord(writeStoredZip(pdf))).toEqual({ kind: "problem", part: "files" });
    expect(await checkPortableRecord(writeStoredZip(files.slice(0, -1)))).toEqual({ kind: "problem", part: "files" });
    const extra = [...files, { name: "napomena.txt", data: new Uint8Array([65]) }];
    expect(await checkPortableRecord(writeStoredZip(extra))).toEqual({ kind: "problem", part: "files" });
    expect(await checkPortableRecord(await repack((all) => { all.delete("potvrda-predaje.pdf"); }))).toEqual({ kind: "notRecord" });
  });

  it("says that a daily root is there, and does not say it was checked", async () => {
    const zip = await repack((files) => {
      for (const name of ["dnevni-korijen.json", "kljuc-dnevnog-korijena.pem", "merkle-dokaz.json"]) files.set(name, encode({}));
    }, { dailyRoot: "included" });
    expect(await checkPortableRecord(zip)).toEqual({ kind: "verified", ...FACTS, dailyRoot: true });
  });

  it("says so when the browser cannot check the signature", async () => {
    expect(await checkPortableRecord(RECORD, async () => false)).toEqual({ kind: "unsupported" });
  });
});

describe("compareWithInstitution", () => {
  const matched = { kind: "matched", submittedAt: FACTS.requestedAt, signedAt: FACTS.signedAt } as const;

  it("sends only the number and the fingerprint, and confirms only the same key", async () => {
    const verify = vi.fn(async () => ({ ...matched, keyId: FACTS.keyLabel }));
    expect(await compareWithInstitution(FACTS, verify)).toBe("confirmed");
    expect(verify.mock.calls).toEqual([[{ receiptId: FACTS.submissionId, fingerprint: FACTS.artifactSha256 }]]);
    expect(await compareWithInstitution(FACTS, async () => ({ ...matched, keyId: "0".repeat(16) }))).toBe("otherKey");
  });

  it("passes on the other answers and never confirms on a failure", async () => {
    for (const kind of ["notMatched", "rateLimited", "unavailable"] as const) {
      expect(await compareWithInstitution(FACTS, async () => ({ kind }))).toBe(kind);
    }
    expect(await compareWithInstitution(FACTS, async () => { throw new Error("offline"); })).toBe("unavailable");
  });
});

it("keeps the Croatian copy within PRODUCT §5", () => {
  expect(findForbiddenTerms(Object.values(recordCheckText).join("\n"))).toEqual([]);
});
