import { afterEach, expect, it } from "vitest";
import { createApi } from "@/client/api";
import { notePagePerson } from "@/client/page-person";
import { studioSync, type SaveStatus } from "./studio-sync";

const scope = "9".repeat(64);
const original = { V1: { events: ["earlier"] }, V2: { events: ["current"] } };
function setup(fail = 0, state = JSON.stringify(original), offlineReads = 0, afterLoss?: "committed" | "changed") {
  let reads = 0;
  notePagePerson(scope);
  const statuses: SaveStatus[] = [];
  const writes: { state: string; scope: string; revision: number }[] = [];
  const api = createApi({ baseUrl: "https://example.test", fetchImpl: async (url, init) => {
    expect(String(url)).toBe("https://example.test/api/v1/teacher/works/rad/studio");
    if (init?.method === "GET") {
      if (++reads <= offlineReads) return Response.json({ error: "unavailable" }, { status: 503 });
      if (afterLoss && writes.length > 0) {
        return Response.json({ revision: 4, state: afterLoss === "committed" ? writes[0]!.state : '{"V2":{"other":true}}', scope });
      }
      return Response.json({ revision: 3, state, scope });
    }
    const data = JSON.parse(String(init?.body));
    writes.push(data);
    if (fail && writes.length === 1) return Response.json({ error: fail === 409 ? "conflict" : "unavailable" }, { status: fail });
    return Response.json({ ...data, revision: data.revision + 1 });
  } });
  return { sync: studioSync("rad", 2, status => statuses.push(status), api), statuses, writes, reads: () => reads };
}
afterEach(() => notePagePerson(null));

it("restores only the current edition and serializes overlapping edits, retaining older editions", async () => {
  const { sync, writes, statuses } = setup();
  expect(await sync.open()).toEqual({ notes: original.V2, status: "ready" });
  await Promise.all([sync.save('{"a":1}'), sync.save('{"a":2}'), sync.save('{"a":3}')]);
  expect(writes.map(item => item.revision)).toEqual([3, 4]);
  expect(JSON.parse(writes[1]!.state)).toEqual({ V1: original.V1, V2: { a: 3 } });
  expect(writes[1]!.scope).toEqual(scope);
  expect(statuses.at(-1)).toBe("saved");
  expect(sync.dirty()).toBe(false);
});

it("never overwrites another tab or resends a stale conflict", async () => {
  const { sync, writes, statuses } = setup(409);
  await sync.open();
  await sync.save('{"a":1}');
  await sync.retry();
  expect(statuses.at(-1)).toBe("conflict");
  expect(writes).toHaveLength(1);
  expect(sync.dirty()).toBe(true);
});

it("allows retry after a transient failure and prevents saving after an account switch", async () => {
  const { sync, statuses, writes } = setup(503);
  await sync.open();
  await sync.save('{"a":1}');
  expect(statuses.at(-1)).toBe("retry");
  await sync.retry();
  expect(statuses.at(-1)).toBe("saved");
  notePagePerson("8".repeat(64));
  await sync.save('{"a":2}');
  expect(statuses.at(-1)).toBe("expired");
  expect(writes).toHaveLength(2);
});

it("refuses oversized UTF-8 data and never overwrites an unrecognized format", async () => {
  const { sync, statuses, writes } = setup();
  await sync.open();
  await sync.save(JSON.stringify({ text: "č".repeat(134000) }));
  expect(statuses.at(-1)).toBe("limit");
  expect(writes).toHaveLength(0);
  const bad = setup(0, '{"V2":{"__proto__":{}}}');
  expect((await bad.sync.open()).status).toBe("conflict");
  await bad.sync.save("{}");
  expect(bad.writes).toHaveLength(0);
});

it("retains the newest offline edit and shares one recovery read between concurrent retries and reopen", async () => {
  const { sync, reads, writes, statuses } = setup(0, JSON.stringify({ V1: original.V1 }), 1);
  expect(await sync.open()).toEqual({ notes: {}, status: "offline" });
  expect(sync.dirty()).toBe(false);
  await sync.save('{"a":1}');
  expect(sync.dirty()).toBe(true);
  expect(statuses.at(-1)).toBe("retry");
  const recovering = sync.retry();
  await Promise.all([recovering, sync.save('{"a":2}'), sync.retry(), sync.open()]);
  expect(reads()).toBe(2);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ scope, revision: 3 });
  expect(JSON.parse(writes[0]!.state)).toEqual({ V1: original.V1, V2: { a: 2 } });
  expect(await sync.open()).toEqual({ notes: { a: 2 }, status: "saved" });
  expect(sync.dirty()).toBe(false);
});

it("tries another read on reopening, even after a failed manual recovery", async () => {
  const { sync, reads, writes, statuses } = setup(0, "{}", 2);
  await sync.open();
  await sync.save('{"note":"privatno"}');
  await sync.retry();
  expect(statuses.at(-1)).toBe("retry");
  expect(sync.dirty()).toBe(true);
  expect(writes).toEqual([]);
  expect(await sync.open()).toEqual({ notes: { note: "privatno" }, status: "saved" });
  expect(reads()).toBe(3);
  expect(writes).toHaveLength(1);
  expect(sync.dirty()).toBe(false);
});

it("restores existing notes on a clean reopen and refuses to replace them with a blind offline edit", async () => {
  const clean = setup(0, JSON.stringify(original), 1);
  await clean.sync.open();
  expect(await clean.sync.open()).toEqual({ notes: original.V2, status: "ready" });
  expect(clean.reads()).toBe(2);
  expect(clean.writes).toHaveLength(0);

  const changed = setup(0, JSON.stringify(original), 1);
  await changed.sync.open();
  await changed.sync.save('{"notes":["offline"]}');
  await changed.sync.retry();
  expect(await changed.sync.open()).toEqual({ notes: { notes: ["offline"] }, status: "conflict" });
  await changed.sync.retry();
  expect(changed.reads()).toBe(2);
  expect(changed.writes).toHaveLength(0);
  expect(changed.sync.dirty()).toBe(true);
});

it("does not recover or send another teacher's offline changes after switching accounts", async () => {
  const { sync, reads, writes, statuses } = setup(0, "{}", 1);
  await sync.open();
  await sync.save('{"note":"privatno"}');
  notePagePerson("8".repeat(64));
  await sync.retry();
  expect(statuses.at(-1)).toBe("expired");
  expect(await sync.open()).toEqual({ status: "expired", notes: {} });
  expect(reads()).toBe(1);
  expect(writes).toHaveLength(0);
});

it("reopens the in-flight note and confirms a lost response without writing twice", async () => {
  const { sync, writes } = setup(503, "{}", 0, "committed");
  await sync.open();
  const saving = sync.save('{"a":1}');
  expect(await sync.open()).toEqual({ status: "saving", notes: { a: 1 } });
  await saving;
  expect(sync.dirty()).toBe(true);
  await sync.retry();
  expect(await sync.open()).toEqual({ status: "saved", notes: { a: 1 } });
  expect(sync.dirty()).toBe(false);
  expect(writes).toHaveLength(1);
});

it("rebases a newer pending note only on the confirmed write", async () => {
  const { sync, writes } = setup(503, "{}", 0, "committed");
  await sync.open();
  const saving = sync.save('{"a":1}');
  await sync.save('{"a":2}');
  await saving;
  await sync.retry();
  expect(writes.map(item => item.revision)).toEqual([3, 4]);
  expect(await sync.open()).toEqual({ status: "saved", notes: { a: 2 } });
});

it("keeps local edits when a different tab changed the revision after a lost response", async () => {
  const { sync, writes } = setup(503, "{}", 0, "changed");
  await sync.open();
  await sync.save('{"a":1}');
  await sync.retry();
  expect(await sync.open()).toEqual({ status: "conflict", notes: { a: 1 } });
  expect(sync.dirty()).toBe(true);
  expect(writes).toHaveLength(1);
});
