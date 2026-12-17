// EVID-KLIJENT-PROVJERA-WEB: the student's browser checks the institution's evidence log itself.
// Pure functions over Web Crypto, no I/O and no clock:
// - the Ed25519 signature of a submission receipt over UTF-8(receiptSchema) ‖ LF ‖ D, where
//   D = SHA-256(JCS(payload)) is recomputed here, never taken from the receipt (D-92);
// - the C2SP signed note of a daily checkpoint (`<origin>\n<size>\n<root base64>\n\n— <name> <b64>\n`,
//   key ID = SHA-256(UTF-8(name) ‖ LF ‖ 0x01 ‖ key32)[:4]);
// - the inclusion proof (RFC 9162 §2.1.3.2) and the consistency proof (§2.1.4.2) of the tree of D-93:
//   leaf SHA-256(0x00 ‖ D), node SHA-256(0x01 ‖ left ‖ right).
// Every check answers true or false (or null) and never throws on bad input.
import { canonicalizeJcs } from "@/domain/forensics/jcs";

const encoder = new TextEncoder();
const HEX64 = /^[0-9a-f]{64}$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const TREE_SIZE = /^(0|[1-9][0-9]*)$/;
const NAME_FORBIDDEN = /[\s+\p{Cc}\p{Cf}\p{Cs}]/u;
const SIGNATURE_PREFIX = "— ";
/** The longest note read (server CHECKPOINT_NOTE_MAX_BYTES); the contract caps it the same way. */
const NOTE_MAX_BYTES = 71_777;
const NOTE_MAX_TEXT_BYTES = 4096;
const NOTE_MAX_SIGNATURES = 16;
/** SPKI DER of an Ed25519 key: this fixed prefix, then the 32 key bytes. */
const ED25519_SPKI_PREFIX = Uint8Array.from([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);
const RECEIPT_SCHEMA = /^ductus-submission-receipt-v[0-9]+$/;

export type Bytes = Uint8Array<ArrayBuffer>;

export function hexToBytes(hex: string): Bytes | null {
  if (!HEX64.test(hex)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromBinary(binary: string): Bytes {
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

/** Standard padded base64 in its one spelling, or null. */
export function decodeBase64(text: string): Bytes | null {
  if (!BASE64.test(text) || text.length % 4 !== 0) return null;
  try {
    const bytes = fromBinary(atob(text));
    return toBase64(bytes) === text ? bytes : null;
  } catch {
    return null;
  }
}

/** Unpadded base64url in its one spelling, or null. */
export function decodeBase64Url(text: string): Bytes | null {
  if (!BASE64URL.test(text) || text.length % 4 === 1) return null;
  const standard = text.replace(/-/g, "+").replace(/_/g, "/");
  const bytes = decodeBase64(standard.padEnd(Math.ceil(standard.length / 4) * 4, "="));
  if (bytes === null) return null;
  return toBase64(bytes).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_") === text ? bytes : null;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.byteLength; }
  return out;
}

async function sha256(...parts: Uint8Array[]): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", concat(...parts)));
}

export const leafHash = (digest: Uint8Array) => sha256(Uint8Array.of(0x00), digest);
export const nodeHash = (left: Uint8Array, right: Uint8Array) => sha256(Uint8Array.of(0x01), left, right);

// Safe integers only: halving and parity by arithmetic, never 32-bit bit operators.
const odd = (n: number) => n % 2 === 1;
const half = (n: number) => Math.floor(n / 2);
const isSize = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** RFC 9162 §2.1.3.2: whether `path` proves leaf hash `leaf` at `index` in the tree of `size` with `root`. */
export async function verifyInclusion(leaf: Uint8Array, index: number, size: number, path: readonly Uint8Array[], root: Uint8Array): Promise<boolean> {
  if (!isSize(index) || !isSize(size) || index >= size) return false;
  let fn = index;
  let sn = size - 1;
  let r: Uint8Array = leaf;
  for (const p of path) {
    if (sn === 0) return false;
    if (odd(fn) || fn === sn) {
      r = await nodeHash(p, r);
      if (!odd(fn)) while (!odd(fn) && fn !== 0) { fn = half(fn); sn = half(sn); }
    } else {
      r = await nodeHash(r, p);
    }
    fn = half(fn);
    sn = half(sn);
  }
  return sn === 0 && sameBytes(r, root);
}

/** RFC 9162 §2.1.4.2: whether `proof` shows the tree (`first`, `firstRoot`) is a prefix of (`second`, `secondRoot`). */
export async function verifyConsistency(
  first: number, second: number, proof: readonly Uint8Array[], firstRoot: Uint8Array, secondRoot: Uint8Array,
): Promise<boolean> {
  if (!isSize(first) || !isSize(second) || first > second) return false;
  if (first === second) return proof.length === 0 && sameBytes(firstRoot, secondRoot);
  // From the empty tree there is nothing to prove; the server answers an empty proof.
  if (first === 0) return proof.length === 0;
  if (proof.length === 0) return false;
  // Step 1: when `first` is a whole subtree of the second tree, its root is the proof's first node.
  const path = isPowerOfTwo(first) ? [firstRoot, ...proof] : [...proof];
  let fn = first - 1;
  let sn = second - 1;
  while (odd(fn)) { fn = half(fn); sn = half(sn); }
  let fr: Uint8Array = path[0]!;
  let sr: Uint8Array = path[0]!;
  for (const c of path.slice(1)) {
    if (sn === 0) return false;
    if (odd(fn) || fn === sn) {
      fr = await nodeHash(c, fr);
      sr = await nodeHash(c, sr);
      if (!odd(fn)) while (!odd(fn) && fn !== 0) { fn = half(fn); sn = half(sn); }
    } else {
      sr = await nodeHash(sr, c);
    }
    fn = half(fn);
    sn = half(sn);
  }
  return sn === 0 && sameBytes(fr, firstRoot) && sameBytes(sr, secondRoot);
}

function isPowerOfTwo(n: number): boolean {
  let k = 1;
  while (k < n) k *= 2;
  return k === n;
}

export type ParsedNote = {
  readonly text: string;
  readonly origin: string;
  readonly treeSize: number;
  readonly rootHash: Bytes;
  readonly signatures: readonly { readonly name: string; readonly keyId: Bytes; readonly signature: Bytes }[];
};

const isOrigin = (value: string) => value.length > 0 && !NAME_FORBIDDEN.test(value);

/** A signed checkpoint note in its one spelling (as the server reads it), or null. */
export function parseNote(note: string): ParsedNote | null {
  if (typeof note !== "string" || /\p{Cs}/u.test(note) || encoder.encode(note).byteLength > NOTE_MAX_BYTES) return null;
  const split = note.indexOf("\n\n");
  if (split < 0) return null;
  const text = note.slice(0, split + 1);
  const block = note.slice(split + 2);
  if (encoder.encode(text).byteLength > NOTE_MAX_TEXT_BYTES) return null;
  const lines = text.split("\n");
  if (lines.length !== 4 || lines[3] !== "") return null;
  const [origin, size, root] = lines as [string, string, string];
  if (!isOrigin(origin) || !TREE_SIZE.test(size)) return null;
  const treeSize = Number(size);
  const rootHash = decodeBase64(root);
  if (!Number.isSafeInteger(treeSize) || rootHash === null || rootHash.byteLength !== 32) return null;
  if (!block.endsWith("\n")) return null;
  const signatureLines = block.slice(0, -1).split("\n");
  if (signatureLines.length > NOTE_MAX_SIGNATURES) return null;
  const signatures: { name: string; keyId: Bytes; signature: Bytes }[] = [];
  for (const line of signatureLines) {
    if (!line.startsWith(SIGNATURE_PREFIX)) return null;
    const rest = line.slice(SIGNATURE_PREFIX.length);
    const space = rest.indexOf(" ");
    if (space <= 0) return null;
    const name = rest.slice(0, space);
    const joined = decodeBase64(rest.slice(space + 1));
    if (!isOrigin(name) || joined === null || joined.byteLength <= 4) return null;
    signatures.push({ name, keyId: joined.slice(0, 4), signature: joined.slice(4) });
  }
  return { text, origin, treeSize, rootHash, signatures };
}

/** The raw 32 bytes of an Ed25519 SPKI DER key, or null. */
export function ed25519Raw(spki: Uint8Array): Bytes | null {
  if (spki.byteLength !== ED25519_SPKI_PREFIX.byteLength + 32) return null;
  if (!sameBytes(spki.subarray(0, ED25519_SPKI_PREFIX.byteLength), ED25519_SPKI_PREFIX)) return null;
  return new Uint8Array(spki.slice(ED25519_SPKI_PREFIX.byteLength));
}

/** The C2SP key ID of an Ed25519 key under `name`. */
export async function noteKeyId(name: string, raw: Uint8Array): Promise<Bytes> {
  return (await sha256(encoder.encode(`${name}\n`), Uint8Array.of(0x01), raw)).slice(0, 4);
}

async function ed25519Verify(spki: Bytes, signature: Uint8Array, data: Uint8Array): Promise<boolean> {
  if (signature.byteLength !== 64) return false;
  try {
    const key = await crypto.subtle.importKey("spki", spki, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, new Uint8Array(signature), new Uint8Array(data));
  } catch {
    return false;
  }
}

/** Whether this browser verifies Ed25519 (Web Crypto); without it nothing here can be checked. */
export async function ed25519Supported(): Promise<boolean> {
  try {
    await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether one of `keys` (SPKI DER Ed25519) signed the note's text under its own origin. Nothing
 * in the note is trusted before that signature verifies over the exact text bytes.
 */
export async function verifyNoteSignature(note: ParsedNote, keys: readonly Bytes[]): Promise<boolean> {
  for (const spki of keys) {
    const raw = ed25519Raw(spki);
    if (raw === null) continue;
    const keyId = await noteKeyId(note.origin, raw);
    for (const line of note.signatures) {
      if (line.name !== note.origin || !sameBytes(line.keyId, keyId)) continue;
      if (await ed25519Verify(spki, line.signature, encoder.encode(note.text))) return true;
    }
  }
  return false;
}

export type ReceiptCheck =
  | { readonly ok: true; readonly digest: string }
  | { readonly ok: false; readonly problem: "malformed" | "digest" | "key" | "signature" };

type PublicKey = { readonly algorithm: string; readonly keyId: string; readonly keyVersion: string; readonly spki: Bytes };

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * A signed submission receipt checked against the server's public keys: D recomputed from the
 * payload must be the receipt's digest, and the Ed25519 key the receipt names must have signed
 * UTF-8(receiptSchema) ‖ LF ‖ D. The answer carries D, the leaf of the evidence log.
 */
export async function verifyReceipt(receipt: unknown, keys: readonly PublicKey[]): Promise<ReceiptCheck> {
  const envelope = record(receipt);
  const payload = record(envelope?.payload);
  const signature = record(envelope?.signature);
  const schema = payload?.receiptSchema;
  if (
    envelope === null || payload === null || signature === null || typeof schema !== "string" || !RECEIPT_SCHEMA.test(schema) ||
    typeof envelope.payloadDigestSha256 !== "string" || signature.algorithm !== "Ed25519" || signature.signatureEncoding !== "raw" ||
    typeof signature.keyId !== "string" || typeof signature.keyVersion !== "string" || typeof signature.signatureBase64Url !== "string"
  ) {
    return { ok: false, problem: "malformed" };
  }
  let digest: Bytes;
  try {
    digest = await sha256(encoder.encode(canonicalizeJcs(payload)));
  } catch {
    return { ok: false, problem: "malformed" };
  }
  if (bytesToHex(digest) !== envelope.payloadDigestSha256) return { ok: false, problem: "digest" };
  const key = keys.find((k) => k.algorithm === "Ed25519" && k.keyId === signature.keyId && k.keyVersion === signature.keyVersion);
  if (key === undefined) return { ok: false, problem: "key" };
  const raw = decodeBase64Url(signature.signatureBase64Url);
  if (raw === null) return { ok: false, problem: "signature" };
  const signed = concat(encoder.encode(`${schema}\n`), digest);
  return (await ed25519Verify(key.spki, raw, signed)) ? { ok: true, digest: bytesToHex(digest) } : { ok: false, problem: "signature" };
}

const EVIDENCE_RECEIPT_SCHEMA = "ductus-evidence-receipt-v2";
const MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:\.000)?Z$/;

/** One receipt key of a work's evidence domain, as the export's kljucevi-potvrda.json lists it. */
export type EvidenceDomainKey = {
  readonly keyId: string;
  readonly keyVersion: string;
  readonly algorithm: string;
  readonly keyBase64Url: string;
  readonly evidenceDomainId: string;
  readonly purpose: string;
  readonly validTo: string | null;
  readonly revokedAt: string | null;
};

export type EvidenceReceiptCheck =
  | { readonly ok: true; readonly payload: Record<string, unknown>; readonly keyId: string }
  | { readonly ok: false; readonly problem: "malformed" | "digest" | "key" | "signature" };

/**
 * NF-S-EVID-IZVOZ-WEB: a segment receipt v2 of an evidence export, under the same rule as the server's verifier
 * (verifySignedEvidenceReceiptV2): D = SHA-256(JCS(payload)) recomputed here must be the receipt's digest, the one key
 * of `keys` with the receipt's key id and version must be an Ed25519 receipt key of the receipt's own evidence domain,
 * not revoked and valid at the accepted minute, and it must have signed UTF-8("ductus-evidence-receipt-v2") ‖ LF ‖ D.
 * As on the server, only `validTo` is compared with `acceptedAt`: `validFrom` bounds the moment of signing, which only
 * the server knows, and the whole minute `acceptedAt` may lie before it (Institution_server EvidenceDomainKey).
 */
export async function verifyEvidenceReceiptV2(receipt: unknown, keys: readonly unknown[]): Promise<EvidenceReceiptCheck> {
  const envelope = record(receipt);
  const payload = record(envelope?.payload);
  const signature = record(envelope?.signature);
  if (
    envelope === null || payload === null || signature === null || payload.receiptSchema !== EVIDENCE_RECEIPT_SCHEMA ||
    typeof envelope.payloadDigestSha256 !== "string" || signature.algorithm !== "Ed25519" ||
    typeof signature.keyId !== "string" || typeof signature.keyVersion !== "string" || typeof signature.signatureBase64Url !== "string" ||
    typeof payload.evidenceDomainId !== "string" || typeof payload.acceptedAt !== "string" || !MINUTE.test(payload.acceptedAt)
  ) {
    return { ok: false, problem: "malformed" };
  }
  let digest: Bytes;
  try {
    digest = await sha256(encoder.encode(canonicalizeJcs(payload)));
  } catch {
    return { ok: false, problem: "malformed" };
  }
  if (bytesToHex(digest) !== envelope.payloadDigestSha256) return { ok: false, problem: "digest" };
  // A key id the list holds twice names no key.
  const named = keys.map(record).filter((k) => k !== null && k.keyId === signature.keyId);
  const key = named.length === 1 ? named[0]! : null;
  if (
    key === null || key.keyVersion !== signature.keyVersion || key.algorithm !== "Ed25519" || key.purpose !== "receipt" ||
    key.evidenceDomainId !== payload.evidenceDomainId || key.revokedAt !== null || typeof key.keyBase64Url !== "string" ||
    (key.validTo !== null && (typeof key.validTo !== "string" || Date.parse(payload.acceptedAt) >= Date.parse(key.validTo)))
  ) {
    return { ok: false, problem: "key" };
  }
  const spki = decodeBase64Url(key.keyBase64Url);
  const raw = decodeBase64Url(signature.signatureBase64Url);
  if (spki === null || ed25519Raw(spki) === null || raw === null) return { ok: false, problem: "signature" };
  const signed = concat(encoder.encode(`${EVIDENCE_RECEIPT_SCHEMA}\n`), digest);
  return (await ed25519Verify(spki, raw, signed)) ? { ok: true, payload, keyId: signature.keyId } : { ok: false, problem: "signature" };
}

/** SHA-256 of bytes as lowercase hex. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return bytesToHex(await sha256(bytes));
}
