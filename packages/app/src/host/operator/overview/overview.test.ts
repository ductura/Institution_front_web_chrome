import { describe, expect, it } from "vitest";

import { readOverview } from "./read";
import { eventsLine, healthLine, reportsLine } from "./view";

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
const event = (seq: number) => ({ seq, at: "2026-12-09T09:00:00.000Z", kind: "auth.login", requestId: null, accountKind: "student", fields: {} });
const report = (n: number, status: string) => ({
  reference: `PR-00000000A${n}`, category: "technical", routedTo: "network_engineer", courseId: null, description: "Izmišljeni opis problema",
  route: null, appVersion: "1.0.0", browser: { family: "chromium", major: 130 }, syncState: null, createdAt: "2026-12-09T08:00:00.000Z",
  status, statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false,
});

type Answers = Partial<Record<"health" | "ready" | "sessions" | "events" | "reports", () => Response>>;
const server = (answers: Answers) => async (input: RequestInfo | URL) => {
  const url = String(input);
  const pick = url.endsWith("/ready") ? answers.ready : url.includes("/ops/sessions/live") ? answers.sessions : url.includes("/ops/events") ? answers.events : url.includes("/problem-reports") ? answers.reports : answers.health;
  return pick ? pick() : Response.json({}, { status: 500 });
};
const good: Answers = {
  health: () => Response.json(health), ready: () => Response.json(ready), sessions: () => Response.json(sessions),
  events: () => Response.json({ events: [event(2), event(1)], next: null }),
  reports: () => Response.json({ reports: [report(1, "received"), report(2, "resolved"), report(3, "received")], truncated: false }),
};

describe("nadzorna početna ploča operatera", () => {
  it("sažima četiri čitanja u brojke i ne nosi nikakav tekst prijave ni događaja", async () => {
    const result = await readOverview({ baseUrl, fetchImpl: server(good) });
    expect(result).toEqual({
      health: { kind: "ready", data: { notReady: null, problems: 1 } },
      sessions: { kind: "ready", data: { total: 3, institutions: 2 } },
      events: { kind: "ready", data: { count: 2, more: false } },
      reports: { kind: "ready", data: { open: 2, truncated: false } },
    });
    expect(JSON.stringify(result)).not.toMatch(/Izmišljeni|PR-0|auth\.login|student/);
  });

  it("neuspjelo čitanje ostaje samo svoje: ostale kartice se i dalje prikazuju", async () => {
    const result = await readOverview({ baseUrl, fetchImpl: server({ ...good, sessions: () => Response.json({}, { status: 500 }), reports: () => Response.json({}, { status: 403 }) }) });
    expect(result.sessions).toEqual({ kind: "unavailable" });
    expect(result.reports).toEqual({ kind: "denied" });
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
    expect(healthLine({ notReady: "draining", problems: 0 })).toEqual({ text: "Poslužitelj se gasi.", bad: true });
    expect(healthLine({ notReady: null, problems: 2 })).toEqual({ text: "Usluge koje nisu u redu: 2.", bad: true });
    expect(healthLine({ notReady: null, problems: 0 })).toEqual({ text: "Sve usluge su u redu.", bad: false });
  });

  it("odrezan popis se ne prikazuje kao točan broj", () => {
    expect(eventsLine({ count: 999, more: true })).toBe("Zabilježenih događaja: najmanje 999.");
    expect(eventsLine({ count: 0, more: false })).toBe("Nema zabilježenih događaja.");
    expect(reportsLine({ open: 4, truncated: true })).toBe("Neriješenih prijava: najmanje 4.");
    expect(reportsLine({ open: 0, truncated: false })).toBe("Nema neriješenih prijava.");
  });
});
