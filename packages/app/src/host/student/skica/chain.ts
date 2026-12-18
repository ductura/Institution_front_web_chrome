// A skica is a blank work kept only on the student's device. Its writing history is a hash chain built on
// the same primitives as the evidence chain (JCS canonical form and SHA-256 from editor-core); nothing here
// talks to a server.
import { sha256WebCrypto } from "../../../../../editor-core/src/document/forensics/crypto.ts";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs.ts";

/** What a record says about the text. Deleted text is described, never carried (variant B, Daniel 18. 12.). */
export type SkicaOp =
  | { readonly kind: "insert"; readonly at: number; readonly length: number; readonly saltedHash: string }
  | { readonly kind: "delete"; readonly at: number; readonly length: number; readonly saltedHash: string };

/** Stays on the device only: the salt and the text (inserted or deleted) behind an op's `saltedHash`. */
export type SkicaSecret = { readonly salt: string; readonly text: string };

/**
 * PROVISIONAL (variant B): the exact shape of a deletion's outgoing form is final only with the Lab#124 fix.
 * Keep every change of it inside `outgoingDelete` and `SkicaOp`.
 */
export async function outgoingOp(kind: "insert" | "delete", at: number, text: string, salt: string): Promise<SkicaOp> {
  return { kind, at, length: text.length, saltedHash: await sha256WebCrypto(canonicalizeJcs({ salt, text })) };
}

export type SkicaRecord = {
  readonly seq: number;
  readonly at: number;
  readonly prev: string;
  /** The part that may leave the device later. */
  readonly op: SkicaOp;
  readonly hash: string;
  /** Device only; never part of the hash and dropped by `outgoingOf`. */
  readonly secret?: SkicaSecret;
};

export const GENESIS = "0".repeat(64);

export function recordHash(r: Pick<SkicaRecord, "seq" | "at" | "prev" | "op">): Promise<string> {
  return sha256WebCrypto(canonicalizeJcs({ v: 1, seq: r.seq, at: r.at, prev: r.prev, op: r.op }));
}

export function randomSalt(): string {
  return [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function appendRecord(chain: readonly SkicaRecord[], op: SkicaOp, at: number, secret?: SkicaSecret): Promise<SkicaRecord> {
  const last = chain[chain.length - 1];
  const base = { seq: last ? last.seq + 1 : 0, at, prev: last ? last.hash : GENESIS, op };
  return { ...base, hash: await recordHash(base), ...(secret ? { secret } : {}) };
}

/** Index of the first record that breaks the chain, or -1 when it holds. Also checks a delete's secret. */
export async function findBreak(chain: readonly SkicaRecord[]): Promise<number> {
  let prev = GENESIS;
  for (let i = 0; i < chain.length; i++) {
    const r = chain[i]!;
    if (r.seq !== i || r.prev !== prev || r.hash !== (await recordHash(r))) return i;
    if (r.secret) {
      const again = await outgoingOp(r.op.kind, r.op.at, r.secret.text, r.secret.salt);
      if (again.kind !== r.op.kind || (again as { saltedHash: string }).saltedHash !== r.op.saltedHash || (again as { length: number }).length !== r.op.length) return i;
    }
    prev = r.hash;
  }
  return -1;
}

export async function verifyChain(chain: readonly SkicaRecord[]): Promise<boolean> {
  return (await findBreak(chain)) === -1;
}

export const headHash = (chain: readonly SkicaRecord[]): string => chain[chain.length - 1]?.hash ?? GENESIS;

/** The records as they may leave the device: no secret, so no deleted content. */
export function outgoingOf(chain: readonly SkicaRecord[]): ReadonlyArray<Omit<SkicaRecord, "secret">> {
  return chain.map(({ secret: _secret, ...rest }) => rest);
}

/** Later task: an occasional upload of only the head hash. The default does nothing and nothing is sent. */
export interface SkicaSidroSender {
  send(skicaId: string, head: string): Promise<void>;
}
export const noopSidroSender: SkicaSidroSender = { async send() {} };

/**
 * Seam for "Pridruži zadatku" (later task): the only thing joining may read is the outgoing form.
 * Not wired to any UI or server yet.
 */
export type SkicaJoinSource = { readonly skicaId: string; readonly finalText: string; readonly records: ReturnType<typeof outgoingOf> };
/** Joining sends the final text of the work and the chain without secrets: no operation carries text. */
export function prepareJoinSource(skicaId: string, chain: readonly SkicaRecord[], finalText = ""): SkicaJoinSource {
  return { skicaId, finalText, records: outgoingOf(chain) };
}
