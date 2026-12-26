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
import { checkPortableRecord, compareWithInstitution, MAX_RECORD_ZIP_BYTES, readPublishedKeys, type RecordFacts } from "./record-check";
import { recordCheckText } from "./record-messages.hr";

const RECORD = new Uint8Array(readFileSync(join(import.meta.dirname, "record.fixture.zip")));
/** The same data in format v2, its list signed with the same key (listSigner of the server's test support). */
const SIGNED = new Uint8Array(readFileSync(join(import.meta.dirname, "record-v2.fixture.zip")));
const FACTS: RecordFacts = {
  submissionId: "c4a1e9d2-7b3f-4a65-8e0c-1f2d3b4c5a69",
  artifactSha256: await sha256Hex(readStoredZip(RECORD)!.get("rad.json")!),
  requestedAt: "2026-11-20T10:58:00.123456Z",
  signedAt: "2026-11-20T10:59:00.654321Z",
  keyLabel: "06e3fd8fda29bb60",
  dailyRoot: false,
  list: "unsigned",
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

  it.each([["v1", RECORD], ["v2", SIGNED]])("refuses the %s record after a change of any single byte", async (_, record) => {
    const accepted: number[] = [];
    for (let i = 0; i < record.byteLength; i += 1) {
      const changed = record.slice();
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
    expect(await checkPortableRecord(RECORD, [], async () => false)).toEqual({ kind: "unsupported" });
  });
});

describe("the signed list of files (v2)", () => {
  const LIST = "potpis-popisa.json";
  const base64Url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const zipOf = (files: ReadonlyMap<string, Uint8Array>) => writeStoredZip([...files].map(([name, data]) => ({ name, data })));
  const parsed = (files: ReadonlyMap<string, Uint8Array>, name: string) => JSON.parse(new TextDecoder().decode(files.get(name)!)) as Json;
  const signedFiles = () => new Map(readStoredZip(SIGNED)!);
  /** The files with a changed PDF whose line of the manifest agrees again. */
  async function changedPdf() {
    const files = signedFiles();
    const pdf = new Uint8Array([...files.get("potvrda-predaje.pdf")!, 10]);
    files.set("potvrda-predaje.pdf", pdf);
    const manifest = parsed(files, "manifest.json") as { files: Json[] };
    const sha256 = await sha256Hex(pdf);
    files.set("manifest.json", encode({ ...manifest, files: manifest.files.map((l) => (l.name === "potvrda-predaje.pdf" ? { ...l, sha256, bytes: pdf.byteLength } : l)) }));
    return files;
  }
  /** `files` with the list signed again by a new key, over `schema`. */
  async function signAgain(files: Map<string, Uint8Array>, schema = "ductura.portable-record-list.v1") {
    const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(files.get("manifest.json")!)));
    const signature = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new Uint8Array([...new TextEncoder().encode(`${schema}\n`), ...digest])));
    const keyBase64Url = base64Url(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey)));
    const list = parsed(files, LIST) as { key: Json; signature: Json };
    files.set(LIST, encode({ ...list, key: { ...list.key, keyBase64Url }, signature: { ...list.signature, signatureBase64Url: base64Url(signature) } }));
    return { zip: zipOf(files), keyBase64Url };
  }

  it("holds for the record the server wrote, signed with the receipt's key", async () => {
    expect(await checkPortableRecord(SIGNED)).toEqual({ kind: "verified", ...FACTS, list: "receiptKey" });
  });

  it("finds a PDF changed together with its line, which v1 does not", async () => {
    expect(await checkPortableRecord(zipOf(await changedPdf()))).toEqual({ kind: "problem", part: "list" });
    const older = await repack((files) => { files.set("potvrda-predaje.pdf", new Uint8Array([1])); });
    expect(await checkPortableRecord(older)).toEqual({ kind: "verified", ...FACTS });
  });

  it("holds a list signed with another key only when the institution publishes that key", async () => {
    const { zip, keyBase64Url } = await signAgain(await changedPdf());
    expect(await checkPortableRecord(zip)).toEqual({ kind: "problem", part: "listKey" });
    expect(await checkPortableRecord(zip, ["another"])).toEqual({ kind: "problem", part: "listKey" });
    expect(await checkPortableRecord(zip, ["another", keyBase64Url])).toEqual({ kind: "verified", ...FACTS, list: "publishedKey" });
  });

  it("refuses a signature over anything but the schema, LF and the digest", async () => {
    const { zip, keyBase64Url } = await signAgain(signedFiles(), "ductura.portable-record-list.v2");
    expect(await checkPortableRecord(zip, [keyBase64Url])).toEqual({ kind: "problem", part: "list" });
  });

  it.each<[string, (list: { key: Json; signature: Json }) => Json]>([
    ["another schema", () => ({ schema: "ductura.portable-record-list.v2" })],
    ["a key more", () => ({ note: "" })],
    ["another algorithm", ({ key }) => ({ key: { ...key, algorithm: "RSA_PSS_SHA256" } })],
    ["a key id that differs from the signature's", ({ key }) => ({ key: { ...key, keyId: "another" } })],
    ["a short signature", ({ signature }) => ({ signature: { ...signature, signatureBase64Url: "AAAA" } })],
  ])("refuses a list with %s", async (_, change) => {
    const files = signedFiles();
    const list = parsed(files, LIST) as { key: Json; signature: Json };
    files.set(LIST, encode({ ...list, ...change(list) }));
    expect(await checkPortableRecord(zipOf(files))).toEqual({ kind: "problem", part: "list" });
  });

  it("refuses v2 without the signature and v1 with one", async () => {
    const files = signedFiles();
    const list = files.get(LIST)!;
    files.delete(LIST);
    expect(await checkPortableRecord(zipOf(files))).toEqual({ kind: "problem", part: "files" });
    const older = new Map([...readStoredZip(RECORD)!, [LIST, list] as const]);
    expect(await checkPortableRecord(zipOf(older))).toEqual({ kind: "problem", part: "files" });
  });
});

describe("readPublishedKeys", () => {
  it("gives the Ed25519 keys, and says why there are none", async () => {
    const keys = [{ algorithm: "Ed25519", keyBase64Url: "one" }, { algorithm: "RSA_PSS_SHA256", keyBase64Url: "two" }];
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { keys } }) as const);
    expect(await readPublishedKeys(call)).toEqual(["one"]);
    expect(call.mock.calls).toEqual([["evidence.log-keys.get", undefined]]);
    expect(await readPublishedKeys(async () => ({ ok: false, status: 401 }))).toBe("signedOut");
    expect(await readPublishedKeys(async () => ({ ok: false, status: 503 }))).toBe("unavailable");
    expect(await readPublishedKeys(async () => { throw new Error("offline"); })).toBe("unavailable");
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
