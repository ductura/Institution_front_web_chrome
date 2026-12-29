// NF-S-EVID-IZVOZ-WEB: the browser's own check of a downloaded evidence export (evidencija-rada.zip), with no request
// to the server: the file is read as it lies on the student's disk. It follows the server's offline check
// (Institution_server server/evidence/evidence-export/verify.ts) as far as a browser can without the server's step
// replayers: the manifest names every file with its size and SHA-256 and nothing else is in the ZIP; the export says
// it is no submission; the chain package lists the segments and receipts by position up to the head the manifest
// names; every receipt v2 is signed by a receipt key of the work's domain that the export carries, and is bound to
// its segment (the segment's SHA-256, the one before it, the receipt before it, the work and the evidence package).
// The steps inside the segments are replayed only by the offline tool (`pnpm evidence:verify --chain`).
// The answer is a closed kind; no value of the file is ever echoed but the file's own SHA-256 and the segment count.
import { isEvidenceMinuteV2 } from "@/domain/forensics/evidence-segment-v2";
import { canonicalizeJcs } from "@/domain/forensics/jcs";

import { readStoredZip } from "./export-zip";
import { ed25519Supported, sha256Hex, verifyEvidenceReceiptV2 } from "./log-crypto";

export const EXPORT_FORMAT = "ductura.evidence-export.v1";
export const EXPORT_CHAIN_FORMAT = "ductura-evidence-chain-v1";
export const EXPORT_FILES = {
  manifest: "manifest.json",
  notice: "procitaj-me.txt",
  chain: "paket.json",
  keys: "kljucevi-potvrda.json",
  notes: "napomene.json",
  disputes: "prigovori.json",
  initialDocument: "dokument-0.json",
} as const;
const MAX_SEGMENTS = 10_000;

/** The part of the export that did not hold, in the order the check reads it. */
export type ExportProblem = "files" | "submission" | "chain" | "receipt" | "binding" | "disputes";

export type ExportCheck =
  | { readonly kind: "verified"; readonly sha256: string; readonly segments: number }
  | { readonly kind: "problem"; readonly part: ExportProblem; readonly sha256: string }
  | { readonly kind: "notExport" }
  | { readonly kind: "unsupported" };

const HEX64 = /^[0-9a-f]{64}$/;
const pad = (index: number) => String(index + 1).padStart(5, "0");
export const segmentFileName = (index: number) => `odsjecak-${pad(index)}.json`;
export const receiptFileName = (index: number) => `potvrda-${pad(index)}.json`;

type Head = { readonly segmentHash: string; readonly segmentCount: number } | null;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

/** The JSON of `bytes` only when the bytes are strict UTF-8 and their own JCS; else undefined. */
function parseJcs(bytes: Uint8Array): unknown {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const value: unknown = JSON.parse(text);
    return canonicalizeJcs(value as never) === text ? value : undefined;
  } catch {
    return undefined;
  }
}

// Keep the optional file aligned with server/evidence/evidence-export/verify.ts.
// A summary position is not proof of who made a change or whether it was discussed.
const disputeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const eventId = /^[a-z][a-z0-9_.:/-]{0,127}$/u;
function validDisputes(bytes: Uint8Array): boolean {
  if (bytes.byteLength > 4 * 1024 * 1024) return false;
  const value = parseJcs(bytes);
  if (!isObject(value) || !hasExactly(value, ["format", "records"]) || value.format !== "ductura.event-disputes.v1" ||
    !Array.isArray(value.records) || value.records.length === 0) return false;
  const ids = new Set<string>();
  let previous = "";
  for (const row of value.records) {
    if (!isObject(row) || !hasExactly(row, ["id", "eventId", "kind", "text", "createdAt"]) ||
      typeof row.id !== "string" || !disputeId.test(row.id) || ids.has(row.id) ||
      typeof row.eventId !== "string" || !eventId.test(row.eventId) ||
      (row.kind !== "amendment" && row.kind !== "dispute") ||
      typeof row.text !== "string" || row.text.length > 2000 || !row.text.trim() || [...row.text].length > 1000 ||
      !isEvidenceMinuteV2(row.createdAt) || row.createdAt < previous) return false;
    ids.add(row.id);
    previous = row.createdAt;
  }
  return true;
}

function isHead(value: unknown): value is Head {
  return value === null || (isObject(value) && hasExactly(value, ["segmentHash", "segmentCount"]) &&
    typeof value.segmentHash === "string" && HEX64.test(value.segmentHash) &&
    Number.isSafeInteger(value.segmentCount) && (value.segmentCount as number) >= 1);
}

const sameHead = (a: Head, b: Head) =>
  a === null || b === null ? a === b : a.segmentHash === b.segmentHash && a.segmentCount === b.segmentCount;

type Manifest = { documentId: string; evidencePackageId: string; head: Head; files: { name: string; sha256: string; bytes: number }[] };

function readManifest(value: unknown): Manifest | "submission" | null {
  if (!isObject(value) || !hasExactly(value, ["format", "submission", "documentId", "evidencePackageId", "head", "files"])) return null;
  if (value.format !== EXPORT_FORMAT) return null;
  if (value.submission !== false) return "submission";
  const { documentId, evidencePackageId, head, files } = value;
  if (typeof documentId !== "string" || documentId === "" || typeof evidencePackageId !== "string" || evidencePackageId === "") return null;
  if (!isHead(head) || !Array.isArray(files)) return null;
  let previous = "";
  for (const file of files as unknown[]) {
    if (!isObject(file) || !hasExactly(file, ["name", "sha256", "bytes"]) || typeof file.name !== "string" || file.name === EXPORT_FILES.manifest ||
      file.name <= previous || typeof file.sha256 !== "string" || !HEX64.test(file.sha256) || !Number.isSafeInteger(file.bytes)) return null;
    previous = file.name;
  }
  return { documentId, evidencePackageId, head, files: files as Manifest["files"] };
}

class Stop {
  constructor(readonly part: ExportProblem) {}
}

type Chain = { segments: string[]; receipts: string[]; head: Head };

function readChain(value: unknown, files: ReadonlyMap<string, Uint8Array>): Chain | null {
  if (!isObject(value) || !hasExactly(value, ["format", "segments", "receipts", "head", "initialDocument", "merkle"])) return null;
  const { format, segments, receipts, head, initialDocument, merkle } = value;
  if (format !== EXPORT_CHAIN_FORMAT || merkle !== null || !isHead(head) || !Array.isArray(segments) || !Array.isArray(receipts)) return null;
  if (segments.length > MAX_SEGMENTS || segments.length !== receipts.length) return null;
  if (!segments.every((name, i) => name === segmentFileName(i)) || !receipts.every((name, i) => name === receiptFileName(i))) return null;
  if (initialDocument === null ? files.has(EXPORT_FILES.initialDocument) : initialDocument !== EXPORT_FILES.initialDocument) return null;
  // A named starting document must be in the export and be its own JCS, as the server's offline check asks
  // (verify.ts: file_missing, chain_malformed); without it the segments cannot be replayed.
  if (initialDocument !== null) {
    const start = files.get(EXPORT_FILES.initialDocument);
    if (start === undefined) throw new Stop("files");
    if (parseJcs(start) === undefined) return null;
  }
  if ((head === null) !== (segments.length === 0) || (head !== null && head.segmentCount !== segments.length)) return null;
  return { segments: segments as string[], receipts: receipts as string[], head };
}

/** The fields of a receipt that must repeat its segment and the receipt before it. */
function bound(payload: Record<string, unknown>, segmentHash: string, previous: { hash: string; receiptId: string; domainId: string } | null, manifest: Manifest): boolean {
  return payload.segmentHash === segmentHash &&
    payload.predecessorSegmentHash === (previous?.hash ?? null) &&
    payload.previousReceiptId === (previous?.receiptId ?? null) &&
    payload.documentId === manifest.documentId &&
    payload.evidencePackageId === manifest.evidencePackageId &&
    typeof payload.receiptId === "string" &&
    (previous === null || payload.evidenceDomainId === previous.domainId);
}

/** One check of an export file's bytes; never throws and makes no request. */
export async function checkEvidenceExport(bytes: Uint8Array, supported: () => Promise<boolean> = ed25519Supported): Promise<ExportCheck> {
  const files = readStoredZip(bytes);
  const manifestBytes = files?.get(EXPORT_FILES.manifest);
  if (files === null || manifestBytes === undefined) return { kind: "notExport" };
  const manifest = readManifest(parseJcs(manifestBytes));
  if (manifest === null) return { kind: "notExport" };
  const sha256 = await sha256Hex(bytes);
  if (manifest === "submission") return { kind: "problem", part: "submission", sha256 };
  if (!(await supported())) return { kind: "unsupported" };
  try {
    // Every listed file is there with its size and hash, and nothing else is.
    const listed = new Set(manifest.files.map((f) => f.name));
    for (const name of files.keys()) if (name !== EXPORT_FILES.manifest && !listed.has(name)) throw new Stop("files");
    for (const file of manifest.files) {
      const data = files.get(file.name);
      if (data === undefined || data.byteLength !== file.bytes || (await sha256Hex(data)) !== file.sha256) throw new Stop("files");
    }
    for (const name of [EXPORT_FILES.notice, EXPORT_FILES.notes, EXPORT_FILES.chain, EXPORT_FILES.keys]) {
      if (!files.has(name)) throw new Stop("files");
    }
    const disputes = files.get(EXPORT_FILES.disputes);
    if (disputes !== undefined && !validDisputes(disputes)) throw new Stop("disputes");
    const chain = readChain(parseJcs(files.get(EXPORT_FILES.chain)!), files);
    if (chain === null || !sameHead(chain.head, manifest.head)) throw new Stop("chain");
    const keys = parseJcs(files.get(EXPORT_FILES.keys)!);
    if (!Array.isArray(keys)) throw new Stop("receipt");

    let previous: { hash: string; receiptId: string; domainId: string } | null = null;
    for (const [index, name] of chain.segments.entries()) {
      const segment = files.get(name);
      const receiptBytes = files.get(chain.receipts[index]!);
      if (segment === undefined || receiptBytes === undefined) throw new Stop("files");
      const receipt = await verifyEvidenceReceiptV2(parseJcs(receiptBytes), keys);
      if (!receipt.ok) throw new Stop("receipt");
      const hash = await sha256Hex(segment);
      if (!bound(receipt.payload, hash, previous, manifest)) throw new Stop("binding");
      previous = { hash, receiptId: receipt.payload.receiptId as string, domainId: receipt.payload.evidenceDomainId as string };
    }
    if (chain.head !== null && previous?.hash !== chain.head.segmentHash) throw new Stop("chain");
    return { kind: "verified", sha256, segments: chain.segments.length };
  } catch (error) {
    return { kind: "problem", part: error instanceof Stop ? error.part : "files", sha256 };
  }
}
