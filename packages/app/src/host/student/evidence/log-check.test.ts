// EVID-KLIJENT-PROVJERA-WEB: the whole check against an invented server: the happy path, a later
// log that extends the kept one, and every way a server could answer wrongly. Invented data only.
import { describe, expect, it } from "vitest";

import { bytesToHex, hexToBytes, leafHash, type Bytes } from "./log-crypto";
import { browserCheckpointStore, checkReceiptInLog, type CheckpointStore, type KeptCheckpoint, type LogAnswer, type LogCall } from "./log-check";
import { DOMAIN, b64url, consistencyProof, digests, inclusionPath, mth, receipt, signedNote, signer, type Signer } from "./log.fixture";

const ORIGIN = "demo.ustanova.example/evidencija";
const NOW = new Date("2026-12-05T12:00:00Z");

/** An invented server: a log of digests, one checkpoint per day (the log's size at that day's end). */
type Server = { key: Signer; noteKey: Signer; digests: string[]; days: { day: string; size: number }[]; origin: string; calls: string[] };

async function answer(server: Server, id: string, query: Readonly<Record<string, string>> | undefined): Promise<LogAnswer> {
  const leaves: Bytes[] = await Promise.all(server.digests.map((d) => leafHash(hexToBytes(d)!)));
  const pick = query?.day === undefined ? server.days.at(-1) : server.days.find((d) => d.day === query.day);
  const checkpointOf = async (size: number, day: string) => {
    const root = await mth(leaves.slice(0, size));
    return { day, note: await signedNote(server.noteKey, server.origin, size, root), treeSize: size, rootHash: bytesToHex(root) };
  };
  if (id === "evidence.log-keys.get") {
    return { ok: true, status: 200, body: { keys: [
      { algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", encoding: "spki-der", keyBase64Url: b64url(server.key.spki) },
      { algorithm: "Ed25519", keyId: "demo-note-key", keyVersion: "1", encoding: "spki-der", keyBase64Url: b64url(server.key.spki) },
    ] } };
  }
  if (pick === undefined) return { ok: false, status: 404 };
  if (id === "evidence.log-inclusion.get") {
    const index = server.digests.indexOf(query!.digest!);
    if (index < 0 || index >= pick.size) return { ok: false, status: 404 };
    return { ok: true, status: 200, body: { checkpoint: await checkpointOf(pick.size, pick.day), leafIndex: index, auditPath: (await inclusionPath(index, leaves.slice(0, pick.size))).map(bytesToHex) } };
  }
  const first = Number(query!.firstSize);
  if (first > pick.size) return { ok: false, status: 409 };
  return { ok: true, status: 200, body: { checkpoint: await checkpointOf(pick.size, pick.day), firstSize: first, proof: (await consistencyProof(first, leaves.slice(0, pick.size))).map(bytesToHex) } };
}

const callOf = (server: Server, edit?: (id: string, a: LogAnswer) => LogAnswer): LogCall => async (id, query) => {
  server.calls.push(id);
  const a = await answer(server, id, query);
  return edit ? edit(id, a) : a;
};

function memoryStore(initial: Record<string, KeptCheckpoint> = {}): CheckpointStore & { kept: Record<string, KeptCheckpoint> } {
  const kept = { ...initial };
  return { kept, read: (d) => kept[d] ?? null, write: (d, k) => { kept[d] = k; } };
}

/** A log of 6 earlier receipts and the student's (index 6), checkpoints on 3 and 4 December. */
async function setup() {
  const key = await signer();
  const mine = await receipt(key, "2026-12-03T10:00:00.000000Z");
  const { digests: others } = await digests(9, "drugi");
  const server: Server = {
    key, noteKey: key, origin: ORIGIN, calls: [],
    digests: [...others.slice(0, 6), mine.digest, ...others.slice(6)],
    days: [{ day: "2026-12-03", size: 7 }, { day: "2026-12-04", size: 9 }],
  };
  return { server, mine, others };
}

const deps = (call: LogCall, store: CheckpointStore) => ({ call, store, now: () => NOW, supported: async () => true });

describe("checkReceiptInLog", () => {
  it("verifies a receipt in the newest checkpoint and keeps that checkpoint for the evidence domain", async () => {
    const { server, mine } = await setup();
    const store = memoryStore();
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).toEqual({ kind: "verified", continued: false });
    expect(store.kept[DOMAIN]).toMatchObject({ origin: ORIGIN, treeSize: 9, day: "2026-12-04", proven: [mine.digest] });
  });

  it("checks that a later checkpoint extends the kept one and keeps the later one", async () => {
    const { server, mine } = await setup();
    const store = memoryStore();
    server.days = server.days.slice(0, 1);
    await checkReceiptInLog(mine.envelope, deps(callOf(server), store));
    expect(store.kept[DOMAIN]?.treeSize).toBe(7);
    server.days.push({ day: "2026-12-04", size: 9 });
    server.calls.length = 0;
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).toEqual({ kind: "verified", continued: true });
    expect(server.calls).toContain("evidence.log-consistency.get");
    expect(store.kept[DOMAIN]?.treeSize).toBe(9);
  });

  it("finds a rewritten log: the tail after the kept checkpoint is fine, an earlier leaf changed is not", async () => {
    const { server, mine, others } = await setup();
    const store = memoryStore();
    server.days = server.days.slice(0, 1);
    await checkReceiptInLog(mine.envelope, deps(callOf(server), store));
    // The server rewrites leaf 2 (before the kept size 7) and signs a new checkpoint of size 9.
    server.digests[2] = others[8]!;
    server.days.push({ day: "2026-12-04", size: 9 });
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).toEqual({ kind: "problem", part: "consistency" });
    expect(store.kept[DOMAIN]?.treeSize).toBe(7);
  });

  it("finds a log smaller than the kept one, a kept root of the same size that differs and another origin", async () => {
    const { server, mine } = await setup();
    const kept = (k: Partial<KeptCheckpoint>) => memoryStore({ [DOMAIN]: { origin: ORIGIN, treeSize: 9, rootHash: "00".repeat(32), day: "2026-12-04", proven: [], ...k } });
    server.days = server.days.slice(0, 1);
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), kept({ treeSize: 12 })))).toEqual({ kind: "problem", part: "consistency" });
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), kept({ treeSize: 7 })))).toEqual({ kind: "problem", part: "consistency" });
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), kept({ treeSize: 3, origin: "demo.drugo.example" })))).toEqual({ kind: "problem", part: "consistency" });
  });

  it("refuses a checkpoint signed by a key the server does not publish, or whose answer differs from its note", async () => {
    const { server, mine } = await setup();
    server.noteKey = await signer();
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "problem", part: "checkpoint" });
    server.noteKey = server.key;
    const store = memoryStore();
    const lying = callOf(server, (id, a) => (id === "evidence.log-inclusion.get" && a.ok
      ? { ...a, body: { ...(a.body as object), checkpoint: { ...(a.body as { checkpoint: object }).checkpoint, treeSize: 10 } } } : a));
    expect(await checkReceiptInLog(mine.envelope, deps(lying, store))).toEqual({ kind: "problem", part: "checkpoint" });
    expect(store.kept).toEqual({});
  });

  it("refuses an audit path that does not lead to the note's root", async () => {
    const { server, mine } = await setup();
    const wrong = callOf(server, (id, a) => (id === "evidence.log-inclusion.get" && a.ok ? { ...a, body: { ...(a.body as object), leafIndex: 5 } } : a));
    expect(await checkReceiptInLog(mine.envelope, deps(wrong, memoryStore()))).toEqual({ kind: "problem", part: "inclusion" });
  });

  it("refuses a changed receipt and a receipt signed by a key that is not published", async () => {
    const { server, mine } = await setup();
    const changed = { ...mine.envelope, payload: { ...(mine.envelope.payload as object), revision: 9 } };
    expect(await checkReceiptInLog(changed, deps(callOf(server), memoryStore()))).toEqual({ kind: "problem", part: "receipt" });
    const otherKey = await receipt(await signer(), "2026-12-03T10:00:00.000000Z");
    const renamed = { ...otherKey.envelope, signature: { ...(otherKey.envelope.signature as object), keyId: "demo-staro" } };
    expect(await checkReceiptInLog(renamed, deps(callOf(server), memoryStore()))).toEqual({ kind: "problem", part: "receiptKey" });
    expect(server.calls).not.toContain("evidence.log-inclusion.get");
  });

  it("waits for a receipt whose day has no checkpoint yet, and says when a checkpoint of a later day leaves it out", async () => {
    const { server } = await setup();
    const today = await receipt(server.key, "2026-12-05T09:00:00.000000Z", "2");
    expect(await checkReceiptInLog(today.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "pending" });
    // Signed just before midnight UTC of the newest checkpoint's day: it may enter the log after that checkpoint.
    const late = await receipt(server.key, "2026-12-04T23:59:59.900000Z", "5");
    expect(await checkReceiptInLog(late.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "pending" });
    const left = await receipt(server.key, "2026-12-03T09:00:00.000000Z", "3");
    expect(await checkReceiptInLog(left.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "problem", part: "inclusion" });
    server.days = [];
    expect(await checkReceiptInLog(today.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "pending" });
    const old = await receipt(server.key, "2026-11-20T09:00:00.000000Z", "4");
    expect(await checkReceiptInLog(old.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "unavailable" });
  });

  it("never calls a proved receipt pending: a rewritten tail with an earlier day, a smaller log or a 404 for it are problems", async () => {
    const proved = async () => {
      const { server, mine, others } = await setup();
      const store = memoryStore();
      expect((await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).kind).toBe("verified");
      return { server, mine, others, store };
    };
    // The tail is rewritten without the student's receipt, re-signed, and the newest checkpoint claims an earlier day.
    const rewritten = await proved();
    rewritten.server.digests[6] = rewritten.others[8]!;
    rewritten.server.days = [{ day: "2026-12-02", size: 9 }];
    expect(await checkReceiptInLog(rewritten.mine.envelope, deps(callOf(rewritten.server), rewritten.store))).toEqual({ kind: "problem", part: "consistency" });
    // The log is cut back before the receipt.
    const cut = await proved();
    cut.server.days = [{ day: "2026-12-02", size: 5 }];
    expect(await checkReceiptInLog(cut.mine.envelope, deps(callOf(cut.server), cut.store))).toEqual({ kind: "problem", part: "consistency" });
    // The log still extends the kept one, but the server answers 404 for the proved receipt.
    const hidden = await proved();
    const lying = callOf(hidden.server, (id, a) => (id === "evidence.log-inclusion.get" ? { ok: false, status: 404 } : a));
    expect(await checkReceiptInLog(hidden.mine.envelope, deps(lying, hidden.store))).toEqual({ kind: "problem", part: "inclusion" });
    // No checkpoint at all any more: not pending for a proved receipt.
    hidden.server.days = [];
    expect(await checkReceiptInLog(hidden.mine.envelope, deps(callOf(hidden.server), hidden.store))).toEqual({ kind: "unavailable" });
    expect(hidden.store.kept[DOMAIN]?.treeSize).toBe(9);
  });

  it("holds a receipt it did not prove itself to the kept checkpoint's day, and refuses a day that goes back", async () => {
    const { server, mine } = await setup();
    const store = memoryStore();
    expect((await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).kind).toBe("verified");
    expect(store.kept[DOMAIN]?.day).toBe("2026-12-04");
    // Receipt B of 3 December, never proved here; the server answers 404 for it and gives the same
    // signed note (same size and root) as its newest checkpoint, now claiming B's own day.
    const other = await receipt(server.key, "2026-12-03T09:00:00.000000Z", "6");
    server.days = [{ day: "2026-12-03", size: 9 }];
    expect(await checkReceiptInLog(other.envelope, deps(callOf(server), store))).toEqual({ kind: "problem", part: "consistency" });
    // The same with the kept day: the kept day decides, B's day has passed it.
    server.days = [{ day: "2026-12-04", size: 9 }];
    expect(await checkReceiptInLog(other.envelope, deps(callOf(server), store))).toEqual({ kind: "problem", part: "inclusion" });
    // Without anything kept the newest day alone decides, with one day of grace.
    expect(await checkReceiptInLog(other.envelope, deps(callOf(server), memoryStore()))).toEqual({ kind: "problem", part: "inclusion" });
    // The proved receipt's own answer may not go back in time either.
    server.days = [{ day: "2026-12-03", size: 9 }];
    expect(await checkReceiptInLog(mine.envelope, deps(callOf(server), store))).toEqual({ kind: "problem", part: "consistency" });
  });

  it("is unavailable on a refused or malformed answer, signed out on 401 and unsupported without Ed25519", async () => {
    const { server, mine } = await setup();
    const status = (s: number): LogCall => async () => ({ ok: false, status: s });
    expect(await checkReceiptInLog(mine.envelope, deps(status(401), memoryStore()))).toEqual({ kind: "signedOut" });
    expect(await checkReceiptInLog(mine.envelope, deps(status(503), memoryStore()))).toEqual({ kind: "unavailable" });
    const extra = callOf(server, (id, a) => (id === "evidence.log-keys.get" && a.ok ? { ...a, body: { ...(a.body as object), extra: 1 } } : a));
    expect(await checkReceiptInLog(mine.envelope, deps(extra, memoryStore()))).toEqual({ kind: "unavailable" });
    const thrown: LogCall = async () => { throw new Error("network"); };
    expect(await checkReceiptInLog(mine.envelope, deps(thrown, memoryStore()))).toEqual({ kind: "unavailable" });
    expect(await checkReceiptInLog(mine.envelope, { ...deps(callOf(server), memoryStore()), supported: async () => false })).toEqual({ kind: "unsupported" });
  });
});

describe("browserCheckpointStore", () => {
  const kept: KeptCheckpoint = { origin: ORIGIN, treeSize: 9, rootHash: "ab".repeat(32), day: "2026-12-04", proven: ["cd".repeat(32)] };
  const memory = () => {
    const items = new Map<string, string>();
    return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => { items.set(k, v); } } as unknown as Storage;
  };

  it("keeps one checkpoint per domain and reads back only a well-formed one", () => {
    const storage = memory();
    const store = browserCheckpointStore(() => storage);
    store.write(DOMAIN, kept);
    store.write("drugi", { ...kept, treeSize: 2 });
    expect(store.read(DOMAIN)).toEqual(kept);
    expect(store.read("drugi")?.treeSize).toBe(2);
    expect(store.read("__proto__")).toBeNull();
    storage.setItem("ductura.evidence-log.kept.v1", JSON.stringify({ [DOMAIN]: { ...kept, rootHash: "x" } }));
    expect(store.read(DOMAIN)).toBeNull();
    storage.setItem("ductura.evidence-log.kept.v1", JSON.stringify({ [DOMAIN]: { ...kept, proven: ["x"] } }));
    expect(store.read(DOMAIN)).toBeNull();
    storage.setItem("ductura.evidence-log.kept.v1", "{");
    expect(store.read(DOMAIN)).toBeNull();
  });

  it("never lowers a checkpoint another tab kept meanwhile and joins the proven digests", () => {
    const storage = memory();
    const tabA = browserCheckpointStore(() => storage);
    const tabB = browserCheckpointStore(() => storage);
    tabA.write(DOMAIN, { ...kept, treeSize: 12, rootHash: "ef".repeat(32), day: "2026-12-05", proven: ["01".repeat(32)] });
    tabB.write(DOMAIN, { ...kept, proven: ["02".repeat(32)] });
    expect(tabA.read(DOMAIN)).toEqual({ ...kept, treeSize: 12, rootHash: "ef".repeat(32), day: "2026-12-05", proven: ["01".repeat(32), "02".repeat(32)] });
    // Same size, another root: the kept one stays.
    tabB.write(DOMAIN, { ...kept, treeSize: 12, rootHash: "aa".repeat(32), proven: [] });
    expect(tabA.read(DOMAIN)?.rootHash).toBe("ef".repeat(32));
    // A larger checkpoint replaces it.
    tabB.write(DOMAIN, { ...kept, treeSize: 20, rootHash: "bb".repeat(32), day: "2026-12-06", proven: [] });
    expect(tabA.read(DOMAIN)).toMatchObject({ treeSize: 20, rootHash: "bb".repeat(32), day: "2026-12-06" });
  });

  it("keeps nothing when storage refuses", () => {
    const refusing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } as unknown as Storage;
    const store = browserCheckpointStore(() => refusing);
    expect(() => store.write(DOMAIN, kept)).not.toThrow();
    expect(store.read(DOMAIN)).toBeNull();
    expect(browserCheckpointStore(() => undefined).read(DOMAIN)).toBeNull();
  });
});
