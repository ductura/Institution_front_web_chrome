import { describe, expect, it } from "vitest";

import { backupView, BACKUP_STALE_AFTER_HOURS } from "./backups";
import { readBackups, type BackupsData } from "./read";

const baseUrl = "https://ductura.example.invalid";
const now = new Date("2026-12-13T12:00:00.000Z");
const fresh: BackupsData = {
  lastSuccess: { at: "2026-12-13T03:00:00.000Z", bytes: 5_242_880, durationMs: 12_500, databases: 2 },
  offsite: { state: "verified", at: "2026-12-13T03:10:00.000Z" },
  lastFailure: null,
  lastRestore: { at: "2026-12-12T04:00:00.000Z", ok: true, durationMs: 30_000 },
};

describe("sigurnosne kopije, model", () => {
  it("svježa kopija i uspjela proba povrata: bez upozorenja", () => {
    const view = backupView(fresh, now);
    expect(view.warnings).toEqual([]);
    expect(view.empty).toBe(false);
    expect(view.rows.find((r) => r.id === "lastCopy")?.value).toContain("2 baza, 5,0 MB");
    expect(view.rows.find((r) => r.id === "lastRestore")?.tone).toBe("ok");
  });

  it("kopija starija od intervala daje upozorenje i crveni redak", () => {
    const old = { ...fresh, lastSuccess: { ...fresh.lastSuccess!, at: "2026-12-11T03:00:00.000Z" } };
    const view = backupView(old, now);
    expect(view.warnings.join(" ")).toContain(`${BACKUP_STALE_AFTER_HOURS} h`);
    expect(view.rows.find((r) => r.id === "lastCopy")?.tone).toBe("bad");
  });

  it("neuspjela proba povrata i noviji neuspjeh izrade se ne skrivaju", () => {
    const view = backupView({ ...fresh, lastRestore: { at: "2026-12-12T04:00:00.000Z", ok: false, durationMs: 1 }, lastFailure: { at: "2026-12-13T05:00:00.000Z", reason: "run_failed" } }, now);
    expect(view.warnings).toHaveLength(2);
    expect(view.rows.find((r) => r.id === "lastRestore")?.tone).toBe("bad");
    expect(view.rows.find((r) => r.id === "lastFailure")?.value).toContain("Izrada kopije nije uspjela");
  });

  it("starija greška od zadnje uspjele kopije ne daje upozorenje", () => {
    expect(backupView({ ...fresh, lastFailure: { at: "2026-12-10T05:00:00.000Z", reason: "busy" } }, now).warnings).toEqual([]);
  });

  it("ništa zabilježeno: prazno stanje i upozorenja, ne 'u redu'", () => {
    const view = backupView({ lastSuccess: null, offsite: null, lastFailure: null, lastRestore: null }, now);
    expect(view.empty).toBe(true);
    expect(view.warnings).toHaveLength(2);
  });
});

describe("sigurnosne kopije, čitanje", () => {
  const read = (response: () => Response) => readBackups({ baseUrl, fetchImpl: async () => response() });
  it("čita ispravan odgovor", async () => {
    expect(await read(() => Response.json(fresh))).toEqual({ kind: "ready", data: fresh });
  });
  it("401 i 403 su odbijeno, a 500 i neispravno tijelo nedostupno", async () => {
    expect(await read(() => Response.json({ code: "forbidden" }, { status: 403 }))).toEqual({ kind: "denied" });
    expect(await read(() => Response.json({ code: "unauthenticated" }, { status: 401 }))).toEqual({ kind: "denied" });
    expect(await read(() => Response.json({}, { status: 500 }))).toEqual({ kind: "unavailable" });
    expect(await read(() => Response.json({ lastSuccess: "danas" }))).toEqual({ kind: "unavailable" });
    expect(await readBackups({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).toEqual({ kind: "unavailable" });
  });
});
