// NF-S-EVID-IZVOZ-WEB: an invented evidence export (evidencija-rada.zip) in the server's form, signed in the test
// with a key made there (Web Crypto Ed25519): the same names, JCS files, manifest and stored ZIP as the server's
// builder (Institution_server server/evidence/evidence-export). Nothing in it is a real person, work or key.
import { canonicalizeJcs } from "@/domain/forensics/jcs";

const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const sha = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>));
const jcs = (value: unknown) => encoder.encode(canonicalizeJcs(value as never));

export const FIXTURE_DOCUMENT = "rad-demo-izvoz-evidencije-0001";
export const FIXTURE_PACKAGE = "11111111-2222-4333-8444-555555555555";
export const FIXTURE_DOMAIN = "66666666-7777-4888-9999-aaaaaaaaaaaa";
const ACCEPTED = "2026-12-01T10:00:00.000Z";

export type ExportFixtureOptions = {
  /** How many segments; 0 is a record with none yet. */
  readonly segments?: number;
  /** Optional event notes, including malformed specimens with matching manifest hashes. */
  readonly disputes?: unknown;
  readonly submission?: boolean;
  /** Changes one receipt payload after signing (the signature no longer holds). */
  readonly breakSignature?: boolean;
  /** Signs a receipt whose segment hash names another segment (manifest still consistent). */
  readonly unbound?: boolean;
  readonly revoked?: boolean;
  /**
   * The starting document the chain package names: "present" puts dokument-0.json in the export, "missing" names it
   * but leaves the file out of the ZIP and the manifest, "notJcs" puts in bytes that are not their own JCS.
   */
  readonly initialDocument?: "present" | "missing" | "notJcs";
};

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A stored ZIP as the server writes it (no compression, fixed time, UTF-8 names, no comment). */
export function storedZip(entries: readonly { name: string; data: Uint8Array }[], method = 0): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const { name: text, data } of entries) {
    const name = encoder.encode(text);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, method, true); local.setUint16(12, 33, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    const head = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x02014b50, true); head.setUint16(4, 20, true); head.setUint16(6, 20, true); head.setUint16(8, 0x0800, true);
    head.setUint16(10, method, true); head.setUint16(14, 33, true);
    head.setUint32(16, crc, true); head.setUint32(20, data.length, true); head.setUint32(24, data.length, true);
    head.setUint16(28, name.length, true); head.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    central.push(new Uint8Array(head.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/** The files of an invented export, by name, and the ZIP of them. */
export async function exportFixture(options: ExportFixtureOptions = {}): Promise<{ files: Map<string, Uint8Array>; zip: Uint8Array<ArrayBuffer> }> {
  const count = options.segments ?? 2;
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const keyId = "izmisljeni-kljuc-potvrda-1";
  const keys = [{
    keyId, keyVersion: "1", algorithm: "Ed25519", encoding: "spki-der-base64url", keyBase64Url: base64Url(spki),
    evidenceDomainId: FIXTURE_DOMAIN, purpose: "receipt", validFrom: "2026-11-01T00:00:00.000Z", validTo: null,
    revokedAt: options.revoked ? "2026-11-20T00:00:00.000Z" : null,
  }];
  const files = new Map<string, Uint8Array>();
  const pad = (i: number) => String(i + 1).padStart(5, "0");
  let previous: { hash: string; receiptId: string } | null = null;
  const segmentNames: string[] = [];
  const receiptNames: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const segment = jcs({ documentId: FIXTURE_DOCUMENT, sequenceFrom: i * 10 + 1, sequenceTo: i * 10 + 10, text: `Ogledni odsječak ${i + 1}.` });
    const hash = hex(await sha(segment));
    const receiptId = `00000000-0000-4000-8000-00000000000${i + 1}`;
    const payload: Record<string, unknown> = {
      receiptSchema: "ductus-evidence-receipt-v2", receiptId, documentId: FIXTURE_DOCUMENT, evidencePackageId: FIXTURE_PACKAGE,
      evidenceDomainId: FIXTURE_DOMAIN, segmentHash: options.unbound && i === count - 1 ? "e".repeat(64) : hash,
      predecessorSegmentHash: previous?.hash ?? null, previousReceiptId: previous?.receiptId ?? null, acceptedAt: ACCEPTED,
    };
    const digest = await sha(jcs(payload));
    const signed = new Uint8Array([...encoder.encode("ductus-evidence-receipt-v2\n"), ...digest]);
    const signature = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, signed));
    const shown = options.breakSignature && i === 0 ? { ...payload, acceptedAt: "2026-12-01T11:00:00.000Z" } : payload;
    const digestShown = hex(await sha(jcs(shown)));
    const receipt = {
      payload: shown, payloadDigestSha256: digestShown,
      signature: { algorithm: "Ed25519", keyId, keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: base64Url(signature) },
    };
    segmentNames.push(`odsjecak-${pad(i)}.json`);
    receiptNames.push(`potvrda-${pad(i)}.json`);
    files.set(segmentNames[i]!, segment);
    files.set(receiptNames[i]!, jcs(receipt));
    previous = { hash, receiptId };
  }
  const head = previous === null ? null : { segmentHash: previous.hash, segmentCount: count };
  const initialDocument = options.initialDocument === undefined ? null : "dokument-0.json";
  if (options.initialDocument === "present") files.set("dokument-0.json", jcs({ type: "doc", content: [{ type: "paragraph" }] }));
  if (options.initialDocument === "notJcs") files.set("dokument-0.json", encoder.encode('{ "type": "doc" }'));
  files.set("paket.json", jcs({ format: "ductura-evidence-chain-v1", segments: segmentNames, receipts: receiptNames, head, initialDocument, merkle: null }));
  files.set("kljucevi-potvrda.json", jcs(keys));
  files.set("napomene.json", jcs([]));
  if (options.disputes !== undefined) files.set("prigovori.json", options.disputes instanceof Uint8Array ? options.disputes : jcs(options.disputes));
  files.set("procitaj-me.txt", encoder.encode("Ogledna obavijest: izvoz nije predaja.\n"));
  const listed = [...files.keys()].sort();
  const lines = await Promise.all(listed.map(async (name) => ({ name, sha256: hex(await sha(files.get(name)!)), bytes: files.get(name)!.byteLength })));
  files.set("manifest.json", jcs({
    format: "ductura.evidence-export.v1", submission: options.submission ?? false, documentId: FIXTURE_DOCUMENT,
    evidencePackageId: FIXTURE_PACKAGE, head, files: lines,
  }));
  const order = ["manifest.json", ...listed];
  return { files, zip: storedZip(order.map((name) => ({ name, data: files.get(name)! }))) };
}
