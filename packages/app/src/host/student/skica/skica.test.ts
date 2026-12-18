import { describe, expect, it } from "vitest";

import { appendRecord, findBreak, headHash, noopSidroSender, outgoingOf, prepareJoinSource, verifyChain, type SkicaRecord } from "./chain.ts";
import { memoryStorage, SkicaStore } from "./store.ts";

const SECRET_TEXT = "tajni obrisani odlomak";

async function filled() {
  const store = new SkicaStore(memoryStorage(), "a".repeat(64), () => "skica-1");
  const meta = store.create(1000);
  await store.append(meta.id, { kind: "insert", at: 1, text: "Ogledni tekst" }, 1001);
  await store.append(meta.id, { kind: "delete", at: 3, deleted: SECRET_TEXT }, 1002);
  await store.append(meta.id, { kind: "insert", at: 1, text: "dalje" }, 1003);
  return { store, id: meta.id };
}

describe("skica hash chain", () => {
  it("appends, links and verifies", async () => {
    const { store, id } = await filled();
    const chain = store.chain(id);
    expect(chain.map((r) => r.seq)).toEqual([0, 1, 2]);
    expect(chain[1]!.prev).toBe(chain[0]!.hash);
    expect(await verifyChain(chain)).toBe(true);
    expect(await verifyChain([])).toBe(true);
  });

  it("detects a changed record, a removed record and a reordered chain", async () => {
    const { store, id } = await filled();
    const chain = store.chain(id);
    const edited: SkicaRecord[] = [chain[0]!, { ...chain[1]!, at: 5 }, chain[2]!];
    expect(await findBreak(edited)).toBe(1);
    expect(await findBreak([chain[0]!, chain[2]!])).toBe(1);
    expect(await findBreak([chain[1]!, chain[0]!, chain[2]!])).toBe(0);
  });

  it("variant B: a deletion carries length and salted hash, never the content", async () => {
    const { store, id } = await filled();
    const chain = store.chain(id);
    const del = chain[1]!;
    expect(del.op).toMatchObject({ kind: "delete", length: SECRET_TEXT.length });
    const outgoing = JSON.stringify(outgoingOf(chain));
    expect(outgoing).not.toContain(SECRET_TEXT);
    expect(outgoing).not.toContain(del.secret!.salt);
    expect(JSON.stringify(prepareJoinSource(id, chain))).not.toContain(SECRET_TEXT);
    // the hash input is the outgoing form only: altering length or hash breaks the chain
    expect(await findBreak([chain[0]!, { ...del, op: { ...del.op, length: 3 } as never }, chain[2]!])).toBe(1);
    expect(await findBreak([chain[0]!, { ...del, op: { ...del.op, saltedHash: "f".repeat(64) } as never }, chain[2]!])).toBe(1);
    // a secret that does not match the hash is caught on the device
    expect(await findBreak([chain[0]!, { ...del, secret: { salt: del.secret!.salt, text: "drugo" } }, chain[2]!])).toBe(1);
  });

  it("text typed and then deleted appears nowhere in the outgoing form, neither insert nor delete", async () => {
    const store = new SkicaStore(memoryStorage(), "a".repeat(64), () => "s2");
    const id = store.create(1).id;
    const typed = "privremeni odlomak";
    await store.append(id, { kind: "insert", at: 1, text: typed }, 2);
    await store.append(id, { kind: "delete", at: 1, deleted: typed }, 3);
    const chain = store.chain(id);
    expect(chain[0]!.op).toMatchObject({ kind: "insert", length: typed.length });
    expect(chain[0]!.op).not.toHaveProperty("text");
    const outgoing = JSON.stringify(prepareJoinSource(id, chain, "konačni tekst"));
    expect(outgoing).not.toContain(typed);
    expect(outgoing).not.toContain(chain[0]!.secret!.salt);
    expect(outgoing).toContain("konačni tekst");
    expect(await verifyChain(chain)).toBe(true);
  });

  it("the outgoing records still verify without the secret", async () => {
    const { store, id } = await filled();
    const outgoing = outgoingOf(store.chain(id)) as SkicaRecord[];
    expect(await verifyChain(outgoing)).toBe(true);
    expect(headHash(outgoing)).toBe(headHash(store.chain(id)));
  });

  it("the default sidro sender does nothing", async () => {
    await expect(noopSidroSender.send("x", "h")).resolves.toBeUndefined();
    const chain = [await appendRecord([], { kind: "insert", at: 0, length: 1, saltedHash: "h" }, 1)];
    expect(chain[0]!.seq).toBe(0);
  });
});

describe("skica store", () => {
  it("lists newest first, renames, removes with its chain and text, and keeps owners apart", async () => {
    const storage = memoryStorage();
    const mine = new SkicaStore(storage, "a".repeat(64));
    const other = new SkicaStore(storage, "b".repeat(64));
    const first = mine.create(1);
    const second = mine.create(5, "Drugo");
    expect(mine.list().map((m) => m.id)).toEqual([second.id, first.id]);
    expect(other.list()).toEqual([]);
    mine.rename(first.id, "Prvo", 9);
    expect(mine.list()[0]).toMatchObject({ id: first.id, title: "Prvo", updatedAt: 9 });
    await mine.append(first.id, { kind: "insert", at: 0, text: "x" }, 10);
    mine.saveText(first.id, "{}", 11);
    mine.remove(first.id);
    expect(mine.get(first.id)).toBeNull();
    expect(mine.chain(first.id)).toEqual([]);
    expect(mine.readText(first.id)).toBeNull();
  });
});
