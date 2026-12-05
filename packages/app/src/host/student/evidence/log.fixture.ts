// EVID-KLIJENT-PROVJERA-WEB tests: an invented evidence log built the RFC 9162 way (MTH, PATH,
// PROOF/SUBPROOF of §2.1), an invented Ed25519 key, its signed notes and receipts. No real data.
import { canonicalizeJcs } from "@/domain/forensics/jcs";

import { bytesToHex, leafHash, nodeHash, type Bytes } from "./log-crypto";

const encoder = new TextEncoder();
const split = (n: number) => { let k = 1; while (k * 2 < n) k *= 2; return k; };

export async function mth(leaves: readonly Bytes[]): Promise<Bytes> {
  if (leaves.length === 0) return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(0)));
  if (leaves.length === 1) return leaves[0]!;
  const k = split(leaves.length);
  return nodeHash(await mth(leaves.slice(0, k)), await mth(leaves.slice(k)));
}

export async function inclusionPath(m: number, leaves: readonly Bytes[]): Promise<Bytes[]> {
  if (leaves.length <= 1) return [];
  const k = split(leaves.length);
  return m < k
    ? [...(await inclusionPath(m, leaves.slice(0, k))), await mth(leaves.slice(k))]
    : [...(await inclusionPath(m - k, leaves.slice(k))), await mth(leaves.slice(0, k))];
}

async function subproof(m: number, leaves: readonly Bytes[], whole: boolean): Promise<Bytes[]> {
  if (m === leaves.length) return whole ? [] : [await mth(leaves)];
  const k = split(leaves.length);
  return m <= k
    ? [...(await subproof(m, leaves.slice(0, k), whole)), await mth(leaves.slice(k))]
    : [...(await subproof(m - k, leaves.slice(k), false)), await mth(leaves.slice(0, k))];
}

export const consistencyProof = (m: number, leaves: readonly Bytes[]) => (m === 0 ? Promise.resolve([]) : subproof(m, leaves, true));

/** `n` invented receipt digests and their leaf hashes. */
export async function digests(n: number, seed = "demo"): Promise<{ digests: string[]; leaves: Bytes[] }> {
  const list: string[] = [];
  for (let i = 0; i < n; i += 1) list.push(bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`${seed}-${i}`)))));
  const leaves = await Promise.all(list.map((d) => leafHash(Uint8Array.from(d.match(/../g)!.map((h) => parseInt(h, 16))))));
  return { digests: list, leaves };
}

export type Signer = { readonly spki: Bytes; readonly raw: Bytes; readonly sign: (data: Uint8Array) => Promise<Bytes> };

export async function signer(): Promise<Signer> {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { spki, raw, sign: async (data) => new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new Uint8Array(data))) };
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
export const b64url = (bytes: Uint8Array) => b64(bytes).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

export async function signedNote(key: Signer, origin: string, size: number, root: Uint8Array): Promise<string> {
  const text = `${origin}\n${size}\n${b64(root)}\n`;
  const keyId = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...encoder.encode(`${origin}\n`), 1, ...key.raw]))).slice(0, 4);
  const signature = await key.sign(encoder.encode(text));
  return `${text}\n— ${origin} ${b64(new Uint8Array([...keyId, ...signature]))}\n`;
}

export const DOMAIN = "00000000-0000-4000-8000-00000000d0d0";

/** An invented signed submission receipt of `signedAt`, and its digest D. */
export async function receipt(key: Signer, signedAt: string, seed = "1"): Promise<{ envelope: Record<string, unknown>; digest: string }> {
  const payload = {
    receiptSchema: "ductus-submission-receipt-v2", submissionId: `00000000-0000-4000-8000-00000000000${seed}`, evidenceDomainId: DOMAIN,
    principalId: "00000000-0000-4000-8000-0000000000b1", assignmentId: "00000000-0000-4000-8000-0000000000a1", assignmentVersion: 1,
    documentId: "00000000-0000-4000-8000-0000000000c1", evidencePackageId: "00000000-0000-4000-8000-0000000000e1", revision: 3,
    artifactSha256: "ab".repeat(32), evidenceHeadSegmentHash: "cd".repeat(32), evidenceRecord: "continuous",
    requestedAt: signedAt, dueAt: "2026-12-20T22:00:00.000000Z", afterDeadline: false, signedAt,
  };
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(canonicalizeJcs(payload))));
  const signature = await key.sign(new Uint8Array([...encoder.encode("ductus-submission-receipt-v2\n"), ...d]));
  return {
    digest: bytesToHex(d),
    envelope: {
      payload, payloadDigestSha256: bytesToHex(d),
      signature: { algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: b64url(signature) },
    },
  };
}
