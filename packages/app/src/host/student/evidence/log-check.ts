// EVID-KLIJENT-PROVJERA-WEB: one check of a submission receipt against the institution's evidence
// log, done in the browser (RFC 9162). The server's answers are only data: the size and root come
// from the signed note, every proof is checked here, and the last checkpoint this browser saw is
// kept (per evidence domain, which the signed receipt names) so a later log must extend it. The
// `day` of a checkpoint is not in the signed text: it only ever decides "not yet" against "left
// out" when this browser holds nothing signed that decides it, and it is never shown as a fact.
// The transport and the store are passed in; a refused or malformed answer is "unavailable",
// never "verified".
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import {
  decodeBase64Url, ed25519Supported, hexToBytes, leafHash, parseNote, verifyConsistency, verifyInclusion, verifyNoteSignature,
  verifyReceipt, bytesToHex, type Bytes, type ParsedNote,
} from "./log-crypto";

export type LogOperation = "evidence.log-keys.get" | "evidence.log-inclusion.get" | "evidence.log-consistency.get";
export type LogAnswer = { readonly ok: true; readonly status: number; readonly body: unknown } | { readonly ok: false; readonly status: number };
export type LogCall = (id: LogOperation, query: Readonly<Record<string, string>> | undefined) => Promise<LogAnswer>;

/** The last checkpoint this browser accepted for one evidence domain. */
export type KeptCheckpoint = {
  readonly origin: string;
  readonly treeSize: number;
  readonly rootHash: string;
  readonly day: string;
  /** Receipt digests this browser already proved in the domain's log (newest last, at most PROVEN_MAX). */
  readonly proven: readonly string[];
};
export type CheckpointStore = {
  readonly read: (domain: string) => KeptCheckpoint | null;
  readonly write: (domain: string, kept: KeptCheckpoint) => void;
};

/** What went wrong, by the part that did not hold. */
export type LogProblem = "receipt" | "receiptKey" | "checkpoint" | "inclusion" | "consistency";

export type LogCheck =
  | { readonly kind: "verified"; readonly continued: boolean }
  | { readonly kind: "pending" }
  | { readonly kind: "problem"; readonly part: LogProblem }
  | { readonly kind: "unsupported" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const schemaOf = (id: LogOperation) => migrationContracts[id].responses["200"].content["application/json"].schema as Schema;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
/** How many proven receipt digests are kept per domain. */
export const PROVEN_MAX = 64;

class Stop {
  constructor(readonly result: LogCheck) {}
}

const stop = (result: LogCheck): never => { throw new Stop(result); };

async function read(call: LogCall, id: LogOperation, query?: Record<string, string>): Promise<{ status: number; body: unknown }> {
  const answer = await call(id, query);
  if (!answer.ok) {
    if (answer.status === 401) stop({ kind: "signedOut" });
    return { status: answer.status, body: undefined };
  }
  if (answer.status !== 200 || !matchesSchema(schemaOf(id), answer.body)) stop({ kind: "unavailable" });
  return { status: 200, body: answer.body };
}

type Checkpoint = { day: string; note: string; treeSize: number; rootHash: string };

/** The note of a checkpoint, signed by one of the server's keys, with the answer's size and root the note's own. */
async function signedNote(checkpoint: Checkpoint, keys: readonly Bytes[]): Promise<ParsedNote> {
  const note = parseNote(checkpoint.note);
  if (note === null || !(await verifyNoteSignature(note, keys))) return stop({ kind: "problem", part: "checkpoint" });
  if (note.treeSize !== checkpoint.treeSize || bytesToHex(note.rootHash) !== checkpoint.rootHash) return stop({ kind: "problem", part: "checkpoint" });
  return note;
}

const hashes = (list: readonly string[]): Bytes[] => list.map((h) => hexToBytes(h) ?? stop({ kind: "unavailable" }));

/** The UTC day before `day` (YYYY-MM-DD). */
function dayBefore(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/**
 * A receipt not found in the newest checkpoint. When this browser kept a checkpoint of the domain,
 * the newest must extend it first (a smaller or forked log is a consistency problem), and a receipt
 * this browser already proved must stay in the log: a 404 for it is an inclusion problem. Only
 * without such signed ground does the unsigned `day` decide: a checkpoint of a later day than the
 * receipt's that leaves it out is a problem; the receipt's own day gets one day of grace (a receipt
 * signed just before midnight UTC may enter the log after that day's checkpoint).
 */
async function notFound(
  call: LogCall, keys: readonly Bytes[], kept: KeptCheckpoint | null, digest: string, signedDay: string, today: string,
): Promise<LogCheck> {
  const proven = kept?.proven.includes(digest) === true;
  const newest = await read(call, "evidence.log-consistency.get", { firstSize: "0" });
  if (newest.status === 200) {
    const checkpoint = (newest.body as { checkpoint: Checkpoint }).checkpoint;
    const note = await signedNote(checkpoint, keys);
    if (kept !== null) await extendsKept(call, keys, kept, note, checkpoint.day, checkpoint.note);
    if (proven) return { kind: "problem", part: "inclusion" };
    // The kept day never goes back (extendsKept): the later of the two decides, with the same day of grace.
    const day = kept !== null && kept.day > checkpoint.day ? kept.day : checkpoint.day;
    return day > signedDay ? { kind: "problem", part: "inclusion" } : { kind: "pending" };
  }
  if (newest.status !== 404 || proven) return { kind: "unavailable" };
  // No checkpoint in the server's window: a receipt of today or yesterday waits for its day to close.
  return signedDay >= dayBefore(today) ? { kind: "pending" } : { kind: "unavailable" };
}

/** Whether the checkpoint `note` extends the one this browser kept for the domain. */
async function extendsKept(call: LogCall, keys: readonly Bytes[], kept: KeptCheckpoint, note: ParsedNote, day: string, noteText: string): Promise<void> {
  if (kept.origin !== note.origin) stop({ kind: "problem", part: "consistency" });
  // A checkpoint's day is unsigned, but the server named it before: a newer answer may not go back in time.
  if (day < kept.day) stop({ kind: "problem", part: "consistency" });
  const keptRoot = hexToBytes(kept.rootHash) ?? stop({ kind: "unavailable" });
  if (kept.treeSize === note.treeSize) {
    if (bytesToHex(note.rootHash) !== kept.rootHash) stop({ kind: "problem", part: "consistency" });
    return;
  }
  if (kept.treeSize > note.treeSize) stop({ kind: "problem", part: "consistency" });
  const answer = await read(call, "evidence.log-consistency.get", { firstSize: String(kept.treeSize), day });
  if (answer.status === 409) stop({ kind: "problem", part: "consistency" });
  if (answer.status !== 200) stop({ kind: "unavailable" });
  const body = answer.body as { checkpoint: Checkpoint; firstSize: number; proof: string[] };
  // The proof must lead to the very checkpoint the inclusion was checked against.
  if (body.checkpoint.note !== noteText || body.firstSize !== kept.treeSize) stop({ kind: "problem", part: "checkpoint" });
  if (!(await verifyConsistency(kept.treeSize, note.treeSize, hashes(body.proof), keptRoot, note.rootHash))) {
    stop({ kind: "problem", part: "consistency" });
  }
}

export type CheckDeps = { readonly call: LogCall; readonly store: CheckpointStore; readonly now: () => Date; readonly supported?: () => Promise<boolean> };

/** One full check of a signed submission receipt; never throws. */
export async function checkReceiptInLog(receipt: unknown, deps: CheckDeps): Promise<LogCheck> {
  try {
    if (!(await (deps.supported ?? ed25519Supported)())) return { kind: "unsupported" };
    const keysAnswer = await read(deps.call, "evidence.log-keys.get");
    if (keysAnswer.status !== 200) return { kind: "unavailable" };
    const published = (keysAnswer.body as { keys: { algorithm: string; keyId: string; keyVersion: string; keyBase64Url: string }[] }).keys
      .flatMap((k) => {
        const spki = decodeBase64Url(k.keyBase64Url);
        return spki === null ? [] : [{ algorithm: k.algorithm, keyId: k.keyId, keyVersion: k.keyVersion, spki }];
      });
    const keys = published.filter((k) => k.algorithm === "Ed25519").map((k) => k.spki);

    const receiptCheck = await verifyReceipt(receipt, published);
    if (!receiptCheck.ok) return { kind: "problem", part: receiptCheck.problem === "key" ? "receiptKey" : "receipt" };
    const payload = (receipt as { payload: { signedAt?: unknown; evidenceDomainId?: unknown } }).payload;
    const signedDay = typeof payload.signedAt === "string" ? payload.signedAt.slice(0, 10) : "";
    const domain = payload.evidenceDomainId;
    if (!DAY.test(signedDay) || typeof domain !== "string" || domain === "") return { kind: "problem", part: "receipt" };

    const kept = deps.store.read(domain);
    const inclusion = await read(deps.call, "evidence.log-inclusion.get", { digest: receiptCheck.digest });
    if (inclusion.status === 404) return await notFound(deps.call, keys, kept, receiptCheck.digest, signedDay, deps.now().toISOString().slice(0, 10));
    if (inclusion.status !== 200) return { kind: "unavailable" };
    const proof = inclusion.body as { checkpoint: Checkpoint; leafIndex: number; auditPath: string[] };
    const note = await signedNote(proof.checkpoint, keys);
    const leaf = await leafHash(hexToBytes(receiptCheck.digest)!);
    if (!(await verifyInclusion(leaf, proof.leafIndex, note.treeSize, hashes(proof.auditPath), note.rootHash))) {
      return { kind: "problem", part: "inclusion" };
    }

    if (kept !== null) await extendsKept(deps.call, keys, kept, note, proof.checkpoint.day, proof.checkpoint.note);
    const proven = [...(kept?.proven ?? []).filter((d) => d !== receiptCheck.digest), receiptCheck.digest].slice(-PROVEN_MAX);
    const newer = kept === null || note.treeSize > kept.treeSize;
    deps.store.write(domain, newer
      ? { origin: note.origin, treeSize: note.treeSize, rootHash: bytesToHex(note.rootHash), day: proof.checkpoint.day, proven }
      : { ...kept, day: proof.checkpoint.day > kept.day ? proof.checkpoint.day : kept.day, proven });
    return { kind: "verified", continued: kept !== null };
  } catch (error) {
    return error instanceof Stop ? error.result : { kind: "unavailable" };
  }
}

const STORE_KEY = "ductura.evidence-log.kept.v1";

function isKept(value: unknown): value is KeptCheckpoint {
  const v = value as KeptCheckpoint | null;
  return typeof v === "object" && v !== null && typeof v.origin === "string" && Number.isSafeInteger(v.treeSize) && v.treeSize >= 0 &&
    typeof v.rootHash === "string" && hexToBytes(v.rootHash) !== null && typeof v.day === "string" && DAY.test(v.day) &&
    Array.isArray(v.proven) && v.proven.length <= PROVEN_MAX && v.proven.every((d) => typeof d === "string" && HEX64.test(d));
}

/**
 * The kept checkpoints in the browser's local storage: sizes and roots of signed notes and the
 * digests of receipts already proved (no names, no text). Unreadable storage keeps nothing; a kept
 * entry is never lowered by this store's user.
 */
export function browserCheckpointStore(storage: () => Storage | undefined = () => globalThis.localStorage): CheckpointStore {
  const all = (): Record<string, unknown> => {
    try {
      const parsed: unknown = JSON.parse(storage()?.getItem(STORE_KEY) ?? "{}");
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  return {
    read: (domain) => {
      const entry = Object.hasOwn(all(), domain) ? all()[domain] : undefined;
      return isKept(entry) ? entry : null;
    },
    write: (domain, kept) => {
      try {
        // Read again: another tab may have kept a larger checkpoint meanwhile. It is never lowered or
        // replaced by a checkpoint of the same size with another root; the proven digests are joined.
        const stored = all();
        const current = Object.hasOwn(stored, domain) && isKept(stored[domain]) ? stored[domain] : null;
        const keepCurrent = current !== null &&
          (current.treeSize > kept.treeSize || (current.treeSize === kept.treeSize && current.rootHash !== kept.rootHash));
        const base = keepCurrent ? current : kept;
        const day = current !== null && current.rootHash === base.rootHash && current.day > base.day ? current.day : base.day;
        const proven = [...new Set([...(current?.proven ?? []), ...kept.proven])].slice(-PROVEN_MAX);
        storage()?.setItem(STORE_KEY, JSON.stringify({ ...stored, [domain]: { ...base, day, proven } }));
      } catch {
        // Storage refused (private mode, quota): the next check starts without a kept checkpoint.
      }
    },
  };
}
