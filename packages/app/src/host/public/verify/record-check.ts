// R-25: the browser's own check of a downloaded portable record (prenosivi-zapis.zip), with no sign-in and no request.
// It follows the server's offline check (Institution_server server/downloads/portable-record/verify.ts): the manifest
// names every file with its size and SHA-256 and nothing else is there, the receipt is signed by the receipt key the
// record carries, and the submitted text hashes to the receipt's artifactSha256. The ZIP must also be, byte for byte,
// the one the server writes, so a changed byte outside the files is refused too.
// The key comes from the record itself: only compareWithInstitution says whose key it is.
// The Merkle proof of a daily root is left to the offline tool; the answer says when the record holds one.
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { VerificationResult } from "@/components/public-verification/verify-receipt";

import { readStoredZip } from "../../student/evidence/export-zip";
import { decodeBase64Url, ed25519Raw, ed25519Supported, sha256Hex, verifyReceipt } from "../../student/evidence/log-crypto";
import { writeStoredZip } from "../../teacher/merlin/compat";
import type { Verify } from "./model";

export const RECORD_FORMAT = "ductura.portable-record.v1";
const RECEIPT_SCHEMA = "ductus-submission-receipt-v2";
/** The files of a record and the most bytes of each (MAX_PORTABLE_RECORD_FILE_BYTES of the server). */
const MAX_BYTES: Readonly<Record<string, number>> = {
  "manifest.json": 4096,
  "potvrda.json": 16 * 1024,
  "kljuc-potvrde.json": 4096,
  "rad.json": 2 * 1024 * 1024,
  "potvrda-predaje.pdf": 4 * 1024 * 1024,
  "dnevni-korijen.json": 4096,
  "kljuc-dnevnog-korijena.pem": 4096,
  "merkle-dokaz.json": 16 * 1024,
};
const REQUIRED = ["kljuc-potvrde.json", "potvrda-predaje.pdf", "potvrda.json", "rad.json"];
const DAILY_ROOT = ["dnevni-korijen.json", "kljuc-dnevnog-korijena.pem", "merkle-dokaz.json"];
/** All the files at their largest, and room for the ZIP records. */
export const MAX_RECORD_ZIP_BYTES = Object.values(MAX_BYTES).reduce((sum, n) => sum + n, 4096);

export type RecordFacts = {
  readonly submissionId: string;
  readonly artifactSha256: string;
  readonly requestedAt: string;
  readonly signedAt: string;
  /** The label the public check gives a key: the first 16 hex digits of the SHA-256 of its SPKI DER. */
  readonly keyLabel: string;
  readonly dailyRoot: boolean;
};
export type RecordProblem = "files" | "receipt" | "text";
export type RecordCheck =
  | ({ readonly kind: "verified" } & RecordFacts)
  | { readonly kind: "problem"; readonly part: RecordProblem }
  | { readonly kind: "notRecord" | "unsupported" };

const HEX64 = /^[0-9a-f]{64}$/;
const UTC6 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value: unknown, keys: readonly string[]): value is Record<string, unknown> =>
  isObject(value) && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

/** The JSON of `bytes` only when they are strict UTF-8 (a byte order mark included) and their own JCS. */
function parseJcs(bytes: Uint8Array): unknown {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const value: unknown = JSON.parse(text);
    return canonicalizeJcs(value as never) === text ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The files of the ZIP, only when its bytes are exactly those the server's writer gives for them. */
function readRecordZip(bytes: Uint8Array): Map<string, Uint8Array> | null {
  if (bytes.byteLength > MAX_RECORD_ZIP_BYTES) return null;
  const files = readStoredZip(bytes, Object.keys(MAX_BYTES).length);
  if (files === null) return null;
  const again = writeStoredZip([...files].map(([name, data]) => ({ name, data })));
  return again.byteLength === bytes.byteLength && again.every((byte, i) => byte === bytes[i]) ? files : null;
}

type Line = { readonly name: string; readonly sha256: string; readonly bytes: number };
type Manifest = { readonly submissionId: string; readonly dailyRoot: boolean; readonly files: readonly Line[] };

function readManifest(value: unknown): Manifest | null {
  if (!hasExactly(value, ["format", "submissionId", "dailyRoot", "files"]) || value.format !== RECORD_FORMAT) return null;
  const { submissionId, dailyRoot, files } = value;
  if (typeof submissionId !== "string" || (dailyRoot !== "included" && dailyRoot !== "pending") || !Array.isArray(files)) return null;
  const lines = files.every((line: unknown) => hasExactly(line, ["name", "sha256", "bytes"]) &&
    typeof line.name === "string" && typeof line.sha256 === "string" && HEX64.test(line.sha256) && Number.isSafeInteger(line.bytes));
  if (!lines) return null;
  const expected = [...REQUIRED, ...(dailyRoot === "included" ? DAILY_ROOT : [])].sort();
  if (files.length !== expected.length || !files.every((line: Line, i) => line.name === expected[i])) return null;
  return { submissionId, dailyRoot: dailyRoot === "included", files: files as Line[] };
}

async function filesHold(files: ReadonlyMap<string, Uint8Array>, manifest: Manifest): Promise<boolean> {
  if (files.size !== manifest.files.length + 1) return false;
  for (const [name, data] of files) if (data.byteLength > (MAX_BYTES[name] ?? -1)) return false;
  for (const line of manifest.files) {
    const data = files.get(line.name);
    if (data === undefined || data.byteLength !== line.bytes || (await sha256Hex(data)) !== line.sha256) return false;
  }
  return true;
}

/** The receipt's facts when the key of the record may sign it and did (verifySignedSubmissionReceiptV2 of the server). */
async function readReceipt(receipt: unknown, key: unknown, submissionId: string): Promise<Omit<RecordFacts, "dailyRoot"> | null> {
  if (!hasExactly(receipt, ["payload", "payloadDigestSha256", "signature"]) || !isObject(receipt.payload) ||
    !hasExactly(receipt.signature, ["algorithm", "keyId", "keyVersion", "signatureEncoding", "signatureBase64Url"])) return null;
  const { receiptSchema, submissionId: own, artifactSha256, requestedAt, signedAt, evidenceDomainId } = receipt.payload;
  if (receiptSchema !== RECEIPT_SCHEMA || own !== submissionId || typeof artifactSha256 !== "string" || !HEX64.test(artifactSha256) ||
    typeof requestedAt !== "string" || !UTC6.test(requestedAt) || typeof signedAt !== "string" || !UTC6.test(signedAt)) return null;
  if (!hasExactly(key, ["algorithm", "keyId", "keyVersion", "encoding", "keyBase64Url", "evidenceDomainId", "purpose", "validFrom", "validTo", "revokedAt"])) return null;
  const { algorithm, keyId, keyVersion, encoding, keyBase64Url, purpose, validFrom, validTo, revokedAt } = key;
  if (algorithm !== "Ed25519" || encoding !== "spki-der" || purpose !== "receipt" || key.evidenceDomainId !== evidenceDomainId ||
    revokedAt !== null || typeof keyId !== "string" || typeof keyVersion !== "string" || typeof keyBase64Url !== "string") return null;
  // Whole minutes against microseconds: both sides in the receipt's six digits, `validTo` exclusive.
  const utc6 = (minute: string) => minute.replace(".000Z", ".000000Z");
  if (typeof validFrom !== "string" || !MINUTE.test(validFrom) || signedAt < utc6(validFrom)) return null;
  if (validTo !== null && (typeof validTo !== "string" || !MINUTE.test(validTo) || signedAt >= utc6(validTo))) return null;
  const spki = decodeBase64Url(keyBase64Url);
  if (spki === null || ed25519Raw(spki) === null) return null;
  const verdict = await verifyReceipt(receipt, [{ algorithm, keyId, keyVersion, spki }]);
  return verdict.ok ? { submissionId, artifactSha256, requestedAt, signedAt, keyLabel: (await sha256Hex(spki)).slice(0, 16) } : null;
}

/** One check of a record's bytes; never throws and makes no request. */
export async function checkPortableRecord(bytes: Uint8Array, supported: () => Promise<boolean> = ed25519Supported): Promise<RecordCheck> {
  try {
    const files = readRecordZip(bytes);
    const manifestBytes = files?.get("manifest.json");
    if (files === null || manifestBytes === undefined) return { kind: "notRecord" };
    const manifest = readManifest(parseJcs(manifestBytes));
    if (manifest === null) return { kind: "notRecord" };
    if (!(await filesHold(files, manifest))) return { kind: "problem", part: "files" };
    if (!(await supported())) return { kind: "unsupported" };
    const facts = await readReceipt(parseJcs(files.get("potvrda.json")!), parseJcs(files.get("kljuc-potvrde.json")!), manifest.submissionId);
    if (facts === null) return { kind: "problem", part: "receipt" };
    if ((await sha256Hex(files.get("rad.json")!)) !== facts.artifactSha256) return { kind: "problem", part: "text" };
    return { kind: "verified", ...facts, dailyRoot: manifest.dailyRoot };
  } catch {
    return { kind: "notRecord" };
  }
}

export type InstitutionAnswer = "confirmed" | "otherKey" | "notMatched" | "rateLimited" | "unavailable";

/** Whether the institution holds this receipt under the same key; only the receipt's number and the text's SHA-256 are sent. */
export async function compareWithInstitution(facts: RecordFacts, verify: Verify): Promise<InstitutionAnswer> {
  let answer: VerificationResult;
  try {
    answer = await verify({ receiptId: facts.submissionId, fingerprint: facts.artifactSha256 });
  } catch {
    return "unavailable";
  }
  if (answer.kind === "matched") return answer.keyId === facts.keyLabel ? "confirmed" : "otherKey";
  return answer.kind === "matchedByCode" ? "unavailable" : answer.kind;
}
