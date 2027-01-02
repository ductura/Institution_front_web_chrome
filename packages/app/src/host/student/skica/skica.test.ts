// @vitest-environment node
// The local store of skice and its saver: kept per person, reopened from the device, never "saved" when the storage
// refused, and never one tab's text over another's. Invented texts and scopes only.
import { afterEach, describe, expect, it, vi } from "vitest";

// fake-indexeddb comes through editor-core's own test kit (the app has no IndexedDB fake of its own).
import { deps as idb } from "../../../../../../packages/editor-core/src/sync/runner/evidence-test-kit";
import { SkicaSaver, type SaveState } from "./saver.ts";
import { skicaDatabase, SkicaStore, type SaveResult } from "./store.ts";

const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const factory = idb.indexedDB as unknown as IDBFactory;
const store = (owner = ANA) => new SkicaStore(owner, factory);
const drop = (name: string) => new Promise<void>((resolve) => { factory.deleteDatabase(name).onsuccess = () => resolve(); });
afterEach(async () => { vi.useRealTimers(); await drop(skicaDatabase(ANA)); await drop(skicaDatabase(BOR)); });

async function made(s: SkicaStore, now = 1, title = ""): Promise<string> {
  const result = await s.create(now, title);
  if (result.kind !== "created") throw new Error(result.kind);
  return result.id;
}

describe("skica store", () => {
  it("renames an empty draft without creating text or overwriting another revision", async () => {
    const s = store();
    const id = await made(s);
    expect(await s.save(id, { title: "Plan", text: null }, 0, 2)).toEqual({ kind: "saved", rev: 1 });
    expect(await s.save(id, { title: "Stari naziv", text: null }, 0, 3)).toEqual({ kind: "conflict" });
    expect(await s.read(id)).toMatchObject({ title: "Plan", text: null, rev: 1 });
  });

  it("creates, saves, lists newest first and deletes", async () => {
    const s = store();
    const first = await made(s, 1, "Prva");
    const second = await made(s, 2, "Druga");
    expect((await s.list()).map((m) => m.title)).toEqual(["Druga", "Prva"]);
    expect(await s.save(first, { title: "Prva", text: "{}" }, 0, 3)).toEqual({ kind: "saved", rev: 1 });
    expect((await s.list()).map((m) => m.id)).toEqual([first, second]);
    await s.remove(first);
    expect((await s.list()).map((m) => m.id)).toEqual([second]);
  });

  it("opens the same text again after the page is closed", async () => {
    const id = await made(store());
    await store().save(id, { title: "Ogled", text: '{"type":"doc"}' }, 0, 5);
    expect(await store().read(id)).toEqual({ id, title: "Ogled", text: '{"type":"doc"}', updatedAt: 5, rev: 1 });
  });

  it("keeps two people on one device apart", async () => {
    const id = await made(store(ANA));
    expect(await store(BOR).list()).toEqual([]);
    expect(await store(BOR).read(id)).toBeNull();
  });

  it("keeps the text before a change through later saves, and deletes it with the skica", async () => {
    const s = store();
    const made = await s.create(1);
    const id = made.kind === "created" ? made.id : "";
    expect(await s.keepBefore(id, "prije")).toBe(true);
    await s.save(id, { title: "", text: "poslije" }, 0, 2);
    expect(await s.read(id)).toMatchObject({ text: "poslije", before: "prije", rev: 1 });
    await s.remove(id);
    expect(await s.keepBefore(id, "prije")).toBe(false);
    expect(await s.read(id)).toBeNull();
  });

  it("two tabs: the later save on an old revision is refused and the first text stays", async () => {
    const id = await made(store());
    const [one, two] = [store(), store()];
    const results = await Promise.all([one.save(id, { title: "", text: "prvi" }, 0, 2), two.save(id, { title: "", text: "drugi" }, 0, 3)]);
    expect(results).toEqual([{ kind: "saved", rev: 1 }, { kind: "conflict" }]);
    expect((await one.read(id))?.text).toBe("prvi");
  });

  it("two tabs: a skica deleted in one is not brought back by a save in the other", async () => {
    const id = await made(store());
    const other = store();
    await other.read(id);
    await store().remove(id);
    expect(await other.save(id, { title: "", text: "tekst" }, 0, 2)).toEqual({ kind: "gone" });
    expect(await other.list()).toEqual([]);
  });

  it("full storage: says so, keeps the last saved text and can save again later", async () => {
    const s = store();
    const id = await made(s);
    await s.save(id, { title: "", text: "staro" }, 0, 2);
    const proto = Object.getPrototypeOf((await transactionStore(s))) as IDBObjectStore;
    const full = vi.spyOn(proto, "put").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    expect(await s.save(id, { title: "", text: "novo" }, 1, 3)).toEqual({ kind: "full" });
    full.mockRestore();
    expect((await s.read(id))?.text).toBe("staro");
    expect(await s.save(id, { title: "", text: "novo" }, 1, 4)).toEqual({ kind: "saved", rev: 2 });
  });

  it("no storage at all: creating and saving say so and reading rejects", async () => {
    const none = new SkicaStore(ANA, null as unknown as IDBFactory);
    expect(await none.create(1)).toEqual({ kind: "unavailable" });
    expect(await none.save("x", { title: "", text: "" }, 0, 1)).toEqual({ kind: "unavailable" });
    await expect(none.list()).rejects.toThrow();
  });
});

/** An object store of the same class the store uses, to make its `put` refuse. */
async function transactionStore(s: SkicaStore): Promise<IDBObjectStore> {
  await s.list();
  return new Promise((resolve) => {
    const request = factory.open(skicaDatabase(ANA));
    request.onsuccess = () => {
      const records = request.result.transaction("skice").objectStore("skice");
      request.result.close();
      resolve(records);
    };
  });
}

describe("skica saver", () => {
  function setup(answers: SaveResult[]) {
    vi.useFakeTimers();
    const saved: Array<{ text: string | null; rev: number }> = [];
    const states: SaveState[] = [];
    const page = { text: "" };
    const saver = new SkicaSaver({
      save: async (_id, { text }, rev) => { saved.push({ text, rev }); return answers.shift() ?? { kind: "saved", rev: rev + 1 }; },
    }, "s1", 0, () => ({ title: "", text: page.text }), () => 1, (state) => states.push(state), 400);
    return { saver, saved, states, type: (text: string) => { page.text = text; saver.changed(); } };
  }

  it("saves once after a pause, on the revision of the last save", async () => {
    const { saver, saved, states, type } = setup([]);
    type("a"); type("ab");
    await vi.advanceTimersByTimeAsync(400);
    type("abc");
    await saver.flush();
    expect(saved).toEqual([{ text: "ab", rev: 0 }, { text: "abc", rev: 1 }]);
    expect(states).toEqual(["waiting", "saved", "waiting", "saved"]);
    expect(saver.clean).toBe(true);
  });

  it("a change typed while a save runs is saved after it", async () => {
    const { saver, saved, type } = setup([]);
    type("a");
    const running = saver.flush();
    type("ab");
    void saver.flush();
    await running;
    expect(saved).toEqual([{ text: "a", rev: 0 }, { text: "ab", rev: 1 }]);
    expect(saver.clean).toBe(true);
  });

  it("a failed save stays visible and unsaved until one succeeds", async () => {
    const { saver, saved, states, type } = setup([{ kind: "full" }, { kind: "full" }]);
    type("a");
    await vi.advanceTimersByTimeAsync(400);
    expect(saver.failed).toBe(true);
    expect(saver.clean).toBe(false);
    type("ab");
    await vi.advanceTimersByTimeAsync(400);
    expect(states).toEqual(["waiting", "full"]);
    await saver.flush();
    expect(states).toEqual(["waiting", "full", "saved"]);
    expect(saved.at(-1)).toEqual({ text: "ab", rev: 0 });
  });

  it.each(["conflict", "gone"] as const)("after %s it stops saving here", async (kind) => {
    const { saver, saved, states, type } = setup([{ kind }]);
    type("a");
    await saver.flush();
    type("ab");
    await vi.advanceTimersByTimeAsync(1000);
    await saver.flush();
    expect(saved).toHaveLength(1);
    expect(states).toEqual(["waiting", kind]);
    expect(saver.failed).toBe(true);
  });
});
