import { afterEach, expect, it } from "vitest";
import { createApi } from "@/client/api";
import { notePagePerson } from "@/client/page-person";
import { studioSync, type SaveStatus } from "./studio-sync";

const scope = "9".repeat(64);
const original = { V1: { events: ["earlier"] }, V2: { events: ["current"] } };
function setup(fail = 0, state = JSON.stringify(original)) {
  notePagePerson(scope);
  const statuses: SaveStatus[] = [];
  const writes: { state: string; scope: string; revision: number }[] = [];
  const api = createApi({ baseUrl: "https://example.test", fetchImpl: async (url, init) => {
    expect(String(url)).toBe("https://example.test/api/v1/teacher/works/rad/studio");
    if (init?.method === "GET") return Response.json({ revision: 3, state, scope });
    const data = JSON.parse(String(init?.body));
    writes.push(data);
    if (fail && writes.length === 1) return Response.json({ error: fail === 409 ? "conflict" : "unavailable" }, { status: fail });
    return Response.json({ ...data, revision: data.revision + 1 });
  } });
  return { sync: studioSync("rad", 2, status => statuses.push(status), api), statuses, writes };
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
