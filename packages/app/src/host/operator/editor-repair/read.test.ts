import { describe, expect, it } from "vitest";

import { parseFaculties, readRepair, setRepair } from "./read";
import { rows, applyChoice } from "./view";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function transport(answer: () => Response) {
  const seen: { method: string; path: string; body: unknown }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    seen.push({ method: init?.method ?? "GET", path: url.pathname, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return answer();
  }) as typeof fetch;
  return { seen, options: { baseUrl: "http://localhost", fetchImpl } };
}
const A = { slug: "fakultet-a", displayName: "Fakultet A", enabled: false, changedAt: null };
const B = { slug: "fakultet-b", displayName: "Fakultet B", enabled: true, changedAt: "2026-12-19T10:00:00.000Z" };

describe("readRepair (app-admin.lekta-editor-repair.get)", () => {
  it("reads the faculties from the administrator's route", async () => {
    const { seen, options } = transport(() => json({ faculties: [A, B] }));
    expect(await readRepair(options)).toEqual({ kind: "ready", faculties: [A, B] });
    expect(seen[0]).toMatchObject({ method: "GET", path: "/api/v1/app-admin/lekta-editor-repair" });
  });
  it("maps refusals and never reads a wrong shape as an empty list or as off", async () => {
    expect(await readRepair(transport(() => json({ error: "forbidden" }, 403)).options)).toEqual({ kind: "forbidden" });
    expect(await readRepair(transport(() => json({ error: "unauthorized" }, 401)).options)).toEqual({ kind: "signedOut" });
    expect(await readRepair(transport(() => json({ error: "unavailable" }, 503)).options)).toEqual({ kind: "unavailable" });
    expect(await readRepair(transport(() => json({ faculties: [{ ...A, enabled: "no" }] })).options)).toEqual({ kind: "unavailable" });
    expect(await readRepair(transport(() => json({})).options)).toEqual({ kind: "unavailable" });
    expect(await readRepair({ baseUrl: "http://localhost", fetchImpl: (async () => { throw new Error("offline"); }) as unknown as typeof fetch })).toEqual({ kind: "unavailable" });
  });
  it("parses strictly: duplicate or malformed slugs, blank names, bad times", () => {
    expect(parseFaculties({ faculties: [A, A] })).toBeNull();
    expect(parseFaculties({ faculties: [{ ...A, slug: "../x" }] })).toBeNull();
    expect(parseFaculties({ faculties: [{ ...A, displayName: " " }] })).toBeNull();
    expect(parseFaculties({ faculties: [{ ...A, changedAt: "jučer" }] })).toBeNull();
    expect(parseFaculties({ faculties: [] })).toEqual([]);
  });
});

describe("setRepair (app-admin.lekta-editor-repair.put)", () => {
  it("sends only {enabled} for the one slug and confirms only on 204", async () => {
    const { seen, options } = transport(() => new Response(null, { status: 204 }));
    expect(await setRepair("fakultet-a", true, options)).toEqual({ kind: "confirmed" });
    expect(seen).toEqual([{ method: "PUT", path: "/api/v1/app-admin/lekta-editor-repair/fakultet-a", body: { enabled: true } }]);
  });
  it("never reads a refusal, the mutation guard or a missing answer as done", async () => {
    expect(await setRepair("fakultet-a", true, transport(() => json({ error: "forbidden" }, 403)).options)).toEqual({ kind: "refused", reason: "forbidden" });
    expect(await setRepair("fakultet-a", true, transport(() => json({ error: "cross_site" }, 403)).options)).toEqual({ kind: "unconfirmed" });
    expect(await setRepair("fakultet-a", true, transport(() => json({ error: "invalid_input" }, 422)).options)).toEqual({ kind: "refused", reason: "invalid" });
    expect(await setRepair("fakultet-a", true, transport(() => json({ error: "unavailable" }, 503)).options)).toEqual({ kind: "refused", reason: "unavailable" });
    expect(await setRepair("fakultet-a", true, { baseUrl: "http://localhost", fetchImpl: (async () => { throw new Error("x"); }) as unknown as typeof fetch })).toEqual({ kind: "unconfirmed" });
  });
  it("sends nothing for a slug that cannot be one (another person's or malformed = refused, not requested)", async () => {
    const { seen, options } = transport(() => new Response(null, { status: 204 }));
    expect(await setRepair("../x", true, options)).toEqual({ kind: "refused", reason: "invalid" });
    expect(seen).toEqual([]);
  });
});

describe("view", () => {
  it("lists by name, off is the default shown, a confirmed choice updates only its faculty", () => {
    const list = rows([B, A]);
    expect(list.map((r) => r.id)).toEqual(["fakultet-a", "fakultet-b"]);
    expect(list[0]!.enabled).toBe(false);
    const next = applyChoice([A, B], "fakultet-a", true, "2026-12-19T11:00:00.000Z");
    expect(next[0]).toMatchObject({ enabled: true, changedAt: "2026-12-19T11:00:00.000Z" });
    expect(next[1]).toEqual(B);
  });
});
