import { describe, expect, it, vi } from "vitest";

import { readEvents, WINDOW_MS } from "./read";
import { eventsPerHour, eventsSummary, visibleEvents } from "./view";

const baseUrl = "https://ductura.example.invalid";
const now = new Date("2026-11-26T12:00:00.000Z");
const event = (seq: number, kind: string, over: object = {}) => ({ seq, at: "2026-11-26T11:00:00.000Z", kind, requestId: null, accountKind: null, fields: {}, ...over });

describe("događaji sustava", () => {
  it("traži prozor od 24 sata i stranicu nakon zadnjeg zapisa", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ events: [event(2, "job.failed")], next: null }));
    const result = await readEvents({ baseUrl, fetchImpl, now, after: 41 });
    expect(result).toEqual({ kind: "ready", data: { events: [event(2, "job.failed")], next: null } });
    const url = new URL(String((fetchImpl.mock.calls[0] as [URL])[0]));
    expect(url.pathname).toBe("/api/v1/ops/events");
    expect(url.searchParams.get("to")).toBe(now.toISOString());
    expect(url.searchParams.get("from")).toBe(new Date(now.getTime() - WINDOW_MS).toISOString());
    expect(url.searchParams.get("after")).toBe("41");
  });

  it.each([401, 403])("ne prikazuje događaje uz odgovor %s", async (status) => {
    await expect(readEvents({ baseUrl, now, fetchImpl: async () => Response.json({ events: [event(1, "a.b")], next: null }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("odbija odgovor s poljem izvan ugovora i prazan odgovor ne broji kao uspjeh", async () => {
    await expect(readEvents({ baseUrl, now, fetchImpl: async () => Response.json({ events: [event(1, "a.b", { user: "demo" })], next: null }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readEvents({ baseUrl, now, fetchImpl: async () => new Response(null, { status: 200 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readEvents({ baseUrl, now, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });

  it("filtrira po početku vrste i sortira od najnovijeg", () => {
    const events = [event(1, "restore.done"), event(3, "job.failed"), event(2, "job.done")];
    expect(visibleEvents(events, " JOB ").map((e) => e.seq)).toEqual([3, 2]);
    expect(visibleEvents(events, "").map((e) => e.seq)).toEqual([3, 2, 1]);
    expect(visibleEvents(events, "xyz")).toEqual([]);
  });

  it("broji po satu samo od najstarijeg učitanog sata do sada, sate imenuje po Zagrebu", () => {
    const events = [event(1, "a.b", { at: "2026-11-26T09:10:00.000Z" }), event(2, "a.b", { at: "2026-11-26T09:50:00.000Z" }), event(3, "c.d", { at: "2026-11-26T11:59:59.000Z" })];
    const row = eventsPerHour(events, now);
    expect(row.map((bar) => bar.value)).toEqual([2, 0, 1, 0]);
    expect(row.map((bar) => bar.label)).toEqual(["10 h", "11 h", "12 h", "13 h"]);
    expect(eventsPerHour([], now)).toEqual([]);
  });

  it("ne crta više od 25 satnih stupaca (24 sata izvan punog sata) ni kad je zapis stariji", () => {
    const row = eventsPerHour([event(1, "a.b", { at: "2026-11-24T12:00:00.000Z" }), event(2, "a.b")], now);
    expect(row).toHaveLength(25);
    expect(row.reduce((sum, bar) => sum + bar.value, 0)).toBe(1);
  });

  it("broji i početni djelomični sat prozora od 24 sata", () => {
    const at = new Date(now.getTime() - 23.75 * 60 * 60 * 1000).toISOString();
    const row = eventsPerHour([event(1, "a.b", { at })], now);
    expect(row.reduce((sum, bar) => sum + bar.value, 0)).toBe(1);
  });

  it("podnosi vrlo dug učitani popis bez rušenja", () => {
    const many = Array.from({ length: 200_000 }, (_, i) => event(i + 1, "a.b"));
    expect(eventsPerHour(many, now).reduce((sum, bar) => sum + bar.value, 0)).toBe(200_000);
  });

  it("sažetak: broj, najnoviji zapis i najčešća vrsta (izjednačenje po imenu)", () => {
    const summary = eventsSummary([event(1, "job.done"), event(4, "auth.ok"), event(3, "job.done"), event(2, "auth.ok")]);
    expect(summary).toEqual({ total: 4, latest: event(4, "auth.ok"), common: { kind: "auth.ok", count: 2 } });
    expect(eventsSummary([])).toEqual({ total: 0, latest: null, common: null });
  });
});
