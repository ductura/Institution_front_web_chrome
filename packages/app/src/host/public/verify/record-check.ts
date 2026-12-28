// R-25: the browser's own check of a downloaded portable record (prenosivi-zapis.zip), with no sign-in and no request.
// It follows the server's offline check (Institution_server server/downloads/portable-record/verify.ts): the manifest
// names every file with its size and SHA-256 and nothing else is there, the receipt is signed by the receipt key the
// record carries, and the submitted text hashes to the receipt's artifactSha256. The ZIP must also be, byte for byte,
// the one the server writes, so a changed byte outside the files is refused too.
// Format v2 also signs that list (potpis-popisa.json), so a PDF changed together with its line is found. The list's key
// must be the receipt's or one the institution publishes; any other key could be made by whoever changed the file.
// The receipt's key comes from the record itself: only compareWithInstitution says whose key it is.
// The Merkle proof of a daily root is left to the offline tool; the answer says when the record holds one.
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { VerificationResult } from "@/components/public-verification/verify-receipt";

import { readStoredZip } from "../../student/evidence/export-zip";
import { decodeBase64Url, ed25519Raw, ed25519Supported, ed25519Verify, hexToBytes, sha256Hex, verifyReceipt } from "../../student/evidence/log-crypto";
import type { LogCall } from "../../student/evidence/log-check";
import { apiLogCall } from "../../student/evidence/port";
import { writeStoredZip } from "../../teacher/merlin/compat";
import type { Verify } from "./model";

const RECORD_FORMAT = "ductura.portable-record.v1";
const SIGNED_RECORD_FORMAT = "ductura.portable-record.v2";
const LIST_SCHEMA = "ductura.portable-record-list.v1";
const LIST_SIGNATURE = "potpis-popisa.json";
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
  [LIST_SIGNATURE]: 4096,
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
  /** Whose key signed the list of files; "unsigned" for v1, where a PDF changed with its line is not found. */
  readonly list: "unsigned" | "receiptKey" | "publishedKey";
};
/** "listKey": everything holds, but the list is signed with a key that is neither the receipt's nor a published one given. */
export type RecordProblem = "files" | "receipt" | "list" | "text" | "listKey";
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
type Manifest = { readonly submissionId: string; readonly dailyRoot: boolean; readonly signed: boolean; readonly files: readonly Line[] };

function readManifest(value: unknown): Manifest | null {
  if (!hasExactly(value, ["format", "submissionId", "dailyRoot", "files"])) return null;
  const signed = value.format === SIGNED_RECORD_FORMAT;
  if (!signed && value.format !== RECORD_FORMAT) return null;
  const { submissionId, dailyRoot, files } = value;
  if (typeof submissionId !== "string" || (dailyRoot !== "included" && dailyRoot !== "pending") || !Array.isArray(files)) return null;
  const lines = files.every((line: unknown) => hasExactly(line, ["name", "sha256", "bytes"]) &&
    typeof line.name === "string" && typeof line.sha256 === "string" && HEX64.test(line.sha256) && Number.isSafeInteger(line.bytes));
  if (!lines) return null;
  const expected = [...REQUIRED, ...(dailyRoot === "included" ? DAILY_ROOT : [])].sort();
  if (files.length !== expected.length || !files.every((line: Line, i) => line.name === expected[i])) return null;
  return { submissionId, dailyRoot: dailyRoot === "included", signed, files: files as Line[] };
}

async function filesHold(files: ReadonlyMap<string, Uint8Array>, manifest: Manifest): Promise<boolean> {
  // No line names the manifest itself nor, in v2, the signature over it.
  if (files.size !== manifest.files.length + (manifest.signed ? 2 : 1) || files.has(LIST_SIGNATURE) !== manifest.signed) return false;
  for (const [name, data] of files) if (data.byteLength > (MAX_BYTES[name] ?? -1)) return false;
  for (const line of manifest.files) {
    const data = files.get(line.name);
    if (data === undefined || data.byteLength !== line.bytes || (await sha256Hex(data)) !== line.sha256) return false;
  }
  return true;
}

/** The receipt's facts when the key of the record may sign it and did (verifySignedSubmissionReceiptV2 of the server). */
async function readReceipt(receipt: unknown, key: unknown, submissionId: string): Promise<Omit<RecordFacts, "dailyRoot" | "list"> | null> {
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

const bounded = (value: unknown, max: number) => typeof value === "string" && value.length > 0 && value.length <= max;

/** The key (SPKI, base64url) that signed the schema, LF and the raw SHA-256 of the manifest's bytes, or null (list-signature.ts of the server). */
async function readListKey(manifest: Uint8Array, value: unknown): Promise<string | null> {
  if (!hasExactly(value, ["schema", "key", "signature"]) || value.schema !== LIST_SCHEMA) return null;
  const { key, signature } = value;
  if (!hasExactly(key, ["algorithm", "keyId", "keyVersion", "encoding", "keyBase64Url"]) ||
    !hasExactly(signature, ["algorithm", "keyId", "keyVersion", "signatureEncoding", "signatureBase64Url"])) return null;
  if (key.algorithm !== "Ed25519" || key.encoding !== "spki-der" || signature.algorithm !== "Ed25519" || signature.signatureEncoding !== "raw" ||
    !bounded(key.keyId, 2048) || !bounded(key.keyVersion, 256) || key.keyId !== signature.keyId || key.keyVersion !== signature.keyVersion ||
    typeof key.keyBase64Url !== "string" || typeof signature.signatureBase64Url !== "string") return null;
  const spki = decodeBase64Url(key.keyBase64Url);
  const raw = decodeBase64Url(signature.signatureBase64Url);
  const digest = hexToBytes(await sha256Hex(manifest));
  if (spki === null || ed25519Raw(spki) === null || raw?.byteLength !== 64 || digest === null) return null;
  const signed = new Uint8Array([...new TextEncoder().encode(`${LIST_SCHEMA}\n`), ...digest]);
  return (await ed25519Verify(spki, raw, signed)) ? key.keyBase64Url : null;
}

/**
 * One check of a record's bytes; never throws and makes no request. `publishedKeys` are the institution's public keys
 * (SPKI DER, base64url), read apart from the record: after a key change an older receipt keeps its old key.
 */
export async function checkPortableRecord(
  bytes: Uint8Array, publishedKeys: readonly string[] = [], supported: () => Promise<boolean> = ed25519Supported,
): Promise<RecordCheck> {
  try {
    const files = readRecordZip(bytes);
    const manifestBytes = files?.get("manifest.json");
    if (files === null || manifestBytes === undefined) return { kind: "notRecord" };
    const manifest = readManifest(parseJcs(manifestBytes));
    if (manifest === null) return { kind: "notRecord" };
    if (!(await filesHold(files, manifest))) return { kind: "problem", part: "files" };
    if (!(await supported())) return { kind: "unsupported" };
    const receiptKey = parseJcs(files.get("kljuc-potvrde.json")!);
    const facts = await readReceipt(parseJcs(files.get("potvrda.json")!), receiptKey, manifest.submissionId);
    if (facts === null) return { kind: "problem", part: "receipt" };
    const listKey = manifest.signed ? await readListKey(manifestBytes, parseJcs(files.get(LIST_SIGNATURE)!)) : undefined;
    if (listKey === null) return { kind: "problem", part: "list" };
    if ((await sha256Hex(files.get("rad.json")!)) !== facts.artifactSha256) return { kind: "problem", part: "text" };
    const held = { kind: "verified", ...facts, dailyRoot: manifest.dailyRoot } as const;
    if (listKey === undefined) return { ...held, list: "unsigned" };
    if (listKey === (receiptKey as { keyBase64Url: string }).keyBase64Url) return { ...held, list: "receiptKey" };
    return publishedKeys.includes(listKey) ? { ...held, list: "publishedKey" } : { kind: "problem", part: "listKey" };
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

/** The public keys the institution publishes to a signed-in reader (evidence.log-keys.get); only asked for on the reader's click. */
export async function readPublishedKeys(call: LogCall = apiLogCall()): Promise<readonly string[] | "signedOut" | "unavailable"> {
  try {
    const answer = await call("evidence.log-keys.get", undefined);
    if (!answer.ok) return answer.status === 401 ? "signedOut" : "unavailable";
    const { keys } = answer.body as { keys: readonly { algorithm: string; keyBase64Url: string }[] };
    return keys.filter((key) => key.algorithm === "Ed25519").map((key) => key.keyBase64Url);
  } catch {
    return "unavailable";
  }
}
