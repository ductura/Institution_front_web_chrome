import { describe, expect, it } from "vitest";

import { readOverview } from "./read";
import { sampleMetrics } from "../infrastructure/sample";
import { memoryCeiling, shareOf } from "../infrastructure/view";
import { eventsLine, eventsTile, healthLine, healthTile, loadTile, sessionsTile, tileOf } from "./view";

const baseUrl = "https://ductura.example.invalid";
const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const health = { status: "ok", state: "ok", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "1.0.0" };
const ready = { status: "ready", capabilities: { database: "ok", storage: "ok", signing: "nedostupno", queue: "nije_konfigurirano" } };
const sessions = {
  asOf: "2026-12-09T10:00:00.000Z", total: 3,
  byRole: ["institution_admin", "network_engineer", "mentor", "teacher", "student", "none"].map((role) => ({ role, sessions: role === "student" ? 3 : 0 })),
  byInstitution: [{ institutionId: ID, sessions: 2 }, { institutionId: ID2, sessions: 1 }],
  sessions: [], next: null,
};
const metrics = sampleMetrics("5m", Date.UTC(2026, 11, 11));
const event = (seq: number) => ({ seq, at: `2026-12-09T09:0${seq}:00.000Z`, kind: "auth.login", requestId: null, accountKind: "student", fields: {} });
type Answers = Partial<Record<"health" | "ready" | "sessions" | "events" | "load", () => Response>>;
const server = (answers: Answers) => async (input: RequestInfo | URL) => {
  const url = String(input);
  const pick = url.endsWith("/ready") ? answers.ready : url.includes("/ops/sessions/live") ? answers.sessions : url.includes("/ops/events") ? answers.events : url.includes("/infrastructure/") ? answers.load : answers.health;
  return pick ? pick() : Response.json({}, { status: 500 });
};
const good: Answers = {
  health: () => Response.json(health), ready: () => Response.json(ready), sessions: () => Response.json(sessions),
  events: () => Response.json({ events: [event(2), event(1)], next: null }),
  load: () => Response.json(metrics),
};

describe("nadzorna početna ploča operatera", () => {
  it("sažima četiri čitanja u brojke, ne čita prijave problema i ne nosi tekst događaja", async () => {
    const urls: string[] = [];
    const result = await readOverview({ baseUrl, fetchImpl: async (input) => { urls.push(String(input)); return server(good)(input); } });
    expect(urls.filter((url) => /problem-reports/.test(url))).toEqual([]);
    expect(result).toEqual({
      health: { kind: "ready", data: { notReady: null, problems: 1, unchecked: 2 } },
      sessions: { kind: "ready", data: { total: 3, institutions: 2 } },
      events: { kind: "ready", data: { count: 2, more: false, last: "2026-12-09T09:02:00.000Z" } },
      load: { kind: "ready", data: { cpuPercent: metrics.host.cpuBusyPercent, memoryPercent: shareOf(metrics.host.memoryUsedBytes, memoryCeiling(metrics.host)) } },
    });
    expect(JSON.stringify(result)).not.toMatch(/PR-0|auth\.login|student/);
  });

  it("neuspjelo čitanje ostaje samo svoje: ostale kartice se i dalje prikazuju", async () => {
    const result = await readOverview({ baseUrl, fetchImpl: server({ ...good, sessions: () => Response.json({}, { status: 500 }) }) });
    expect(result.sessions).toEqual({ kind: "unavailable" });
    expect(result.health.kind).toBe("ready");
    expect(result.events.kind).toBe("ready");
  });

  it("prazan ili neispravan odgovor nikad ne daje 'sve u redu'", async () => {
    const result = await readOverview({ baseUrl, fetchImpl: server({ ...good, health: () => Response.json({ status: "ok", host: "db.internal" }) }) });
    expect(result.health).toEqual({ kind: "unavailable" });
    const offline = await readOverview({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } });
    expect(Object.values(offline).map((part) => part.kind)).toEqual(["unavailable", "unavailable", "unavailable", "unavailable"]);
  });

  it("poslužiteljevo stanje i neispravni dijelovi vode redak stanja", () => {
    expect(healthLine({ notReady: "draining", problems: 0, unchecked: 0 })).toEqual({ text: "Poslužitelj se gasi.", bad: true });
    expect(healthLine({ notReady: null, problems: 2, unchecked: 0 })).toEqual({ text: "Usluge koje nisu u redu: 2.", bad: true });
    expect(healthLine({ notReady: null, problems: 0, unchecked: 0 })).toEqual({ text: "Sve usluge su u redu.", bad: false });
    expect(healthLine({ notReady: null, problems: 0, unchecked: 2 })).toEqual({ text: "Nije provjereno: 2.", bad: false });
  });

  it("odrezan popis se ne prikazuje kao točan broj", () => {
    expect(eventsLine({ count: 999, more: true })).toBe("Zabilježenih događaja: najmanje 999.");
    expect(eventsLine({ count: 0, more: false })).toBe("Nema zabilježenih događaja.");
  });

  it("opterećenje bez dopuštenja je svoje 'nije dostupno', a ostale pločice ostaju", async () => {
    const result = await readOverview({ baseUrl, fetchImpl: server({ ...good, load: () => Response.json({}, { status: 403 }) }) });
    expect(result.load).toEqual({ kind: "denied" });
    expect(result.health.kind).toBe("ready");
    expect(tileOf(result.load, loadTile)).toEqual({ value: "Nema podatka", detail: "Za ovaj račun nije dostupno." });
  });

  it("administrator ustanove čita sesije samo svoje ustanove", async () => {
    const urls: string[] = [];
    await readOverview({ baseUrl, scope: "institution", fetchImpl: async (input) => { urls.push(String(input)); return server(good)(input); } });
    expect(urls.some((url) => url.includes("/ops/sessions/live"))).toBe(false);
  });

  it("pločice nose broj, a boju stanja samo uz riječ", () => {
    expect(healthTile({ notReady: null, problems: 0, unchecked: 0 })).toEqual({ value: "0", detail: "Usluge koje nisu u redu", tone: "ok", state: "U redu" });
    expect(healthTile({ notReady: null, problems: 0, unchecked: 2 })).toEqual({ value: "0", detail: "Nije provjereno: 2", tone: "medium", state: "Nije provjereno" });
    expect(healthTile({ notReady: null, problems: 2, unchecked: 2 })).toMatchObject({ value: "2", tone: "high", state: "Poremećaj" });
    expect(healthTile({ notReady: "draining", problems: 0, unchecked: 0 })).toMatchObject({ tone: "critical", state: "Poslužitelj se gasi" });
    expect(sessionsTile({ total: 3, institutions: 2 }, "all")).toEqual({ value: "3", detail: "Ustanova s aktivnom sesijom: 2" });
    expect(sessionsTile({ total: 3, institutions: 1 }, "institution")).toEqual({ value: "3", detail: undefined });
    expect(eventsTile({ count: 999, more: true, last: "2026-12-09T09:02:00.000Z" })).toEqual({ value: "999+", detail: "Zadnji u 10:02" });
    expect(eventsTile({ count: 0, more: false, last: null })).toEqual({ value: "0", detail: "Nema zabilježenih događaja." });
    expect(loadTile({ cpuPercent: 95, memoryPercent: 40 })).toEqual({ value: "95 %", detail: "Memorija: 40 %", tone: "critical", state: "Kritično" });
    expect(loadTile({ cpuPercent: null, memoryPercent: null })).toEqual({ value: "Nema podatka", detail: undefined, tone: undefined, state: undefined });
  });
});
