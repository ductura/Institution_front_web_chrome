import { describe, expect, it } from "vitest";

import { readActionLog, type ActionLogData } from "./read";
import { actionsPerDay, CHART_DAYS, filterRows, NO_FILTER, pageOf, rowsOf } from "./view";

const baseUrl = "https://ductura.example.invalid";
const demo: ActionLogData = {
  truncated: false,
  entries: [
    { at: "2026-11-20T09:00:00.000Z", actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed" },
    { at: "2026-11-22T10:30:00.000Z", actorRole: "operator", action: "role_confirmed", subjectRole: "teacher", outcome: "completed" },
  ],
};

describe("dnevnik radnji (NF-7 OA-3)", () => {
  it("čita samo zapis iz ugovora i vraća ga netaknutog", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}`); return Response.json(demo); };
    await expect(readActionLog({ baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: demo });
    expect(calls).toEqual(["GET /api/v1/institution/admin-actions"]);
  });

  it("prazan zapis je ishod 'prazno', ne greška", async () => {
    const empty = { entries: [], truncated: false };
    await expect(readActionLog({ baseUrl, fetchImpl: async () => Response.json(empty) })).resolves.toEqual({ kind: "ready", data: empty });
  });

  it.each([401, 403])("odgovor %s je 'nema ovlasti'", async (status) => {
    await expect(readActionLog({ baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("greška poslužitelja, mreže ili odgovor izvan ugovora je 'nedostupno'", async () => {
    await expect(readActionLog({ baseUrl, fetchImpl: async () => Response.json({ error: "unavailable" }, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog({ baseUrl, fetchImpl: async () => Response.json({ ...demo, entries: [{ ...demo.entries[0], studentName: "x" }] }) })).resolves.toEqual({ kind: "unavailable" });
  });

  it("redovi idu od najnovijeg, s ulogama riječima", () => {
    const rows = rowsOf(demo.entries);
    expect(rows.map((r) => [r.action, r.actor, r.subject])).toEqual([
      ["Uloga potvrđena", "operater", "nastavnik"],
      ["Pravilo objavljeno", "administrator fakulteta", "—"],
    ]);
  });

  it("ime izvršitelja ide uz ulogu; bez imena (nema ga ili je null ili prazno) ostaje samo uloga", () => {
    const rows = rowsOf([
      { at: "2026-11-23T09:00:00.000Z", actorRole: "institution_admin", action: "hold_placed", subjectRole: null, outcome: "completed", actorName: "Ana Ogledna" },
      { at: "2026-11-22T09:00:00.000Z", actorRole: "operator", action: "hold_released", subjectRole: null, outcome: "completed", actorName: null },
      { at: "2026-11-21T09:00:00.000Z", actorRole: "registry_clerk", action: "export_requested", subjectRole: null, outcome: "completed", actorName: "   " },
      { at: "2026-11-20T09:00:00.000Z", actorRole: "registry_clerk", action: "export_requested", subjectRole: null, outcome: "completed" },
    ]);
    expect(rows.map((r) => r.actor)).toEqual(["Ana Ogledna (administrator fakulteta)", "operater", "referada", "referada"]);
  });

  it("filtri se zbrajaju; ime ne razlikuje velika slova ni dijakritike i ne pogađa redak bez imena", () => {
    const rows = rowsOf([
      { at: "2026-11-23T09:00:00.000Z", actorRole: "institution_admin", action: "hold_placed", subjectRole: null, outcome: "completed", actorName: "Đuro Čakić" },
      { at: "2026-11-22T09:00:00.000Z", actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed", actorName: "Ana Ogledna" },
      { at: "2026-11-21T09:00:00.000Z", actorRole: "operator", action: "hold_placed", subjectRole: null, outcome: "completed", actorName: null },
    ]);
    expect(filterRows(rows, NO_FILTER)).toHaveLength(3);
    expect(filterRows(rows, { ...NO_FILTER, name: " duro CAKIC " }).map((r) => r.actorName)).toEqual(["Đuro Čakić"]);
    expect(filterRows(rows, { ...NO_FILTER, what: "hold_placed" })).toHaveLength(2);
    expect(filterRows(rows, { what: "hold_placed", role: "operator", name: "" })).toHaveLength(1);
    expect(filterRows(rows, { what: "hold_placed", role: "operator", name: "a" })).toEqual([]);
  });

  it("stranice: 25 po stranici, broj izvan raspona se steže, prazan popis je jedna prazna stranica", () => {
    const rows = Array.from({ length: 60 }, (_, n) => n);
    expect(pageOf(rows, 1)).toMatchObject({ pages: 3, from: 1, to: 25, total: 60 });
    expect(pageOf(rows, 3)).toMatchObject({ page: 3, from: 51, to: 60 });
    expect(pageOf(rows, 99).page).toBe(3);
    expect(pageOf(rows, -4).page).toBe(1);
    expect(pageOf(rows, Number.NaN).page).toBe(1);
    expect(pageOf([], 5)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, items: [] });
  });
});

describe("radnje po danu (OP-EKRAN-DNEVNIK)", () => {
  const rows = (...times: string[]) => rowsOf(times.map((at) => ({ at, actorRole: "operator" as const, action: "hold_placed" as const, subjectRole: null, outcome: "completed" as const })));

  it("broji po zagrebačkom danu i crta prazne dane između", () => {
    expect(actionsPerDay(rows("2026-03-28T23:30:00.000Z", "2026-03-29T12:00:00.000Z", "2026-03-31T22:30:00.000Z"))).toEqual({
      cut: false,
      bars: [["29. 03.", 2], ["30. 03.", 0], ["31. 03.", 0], ["01. 04.", 1]].map(([label, value]) => ({ id: expect.any(String), label, value })),
    });
  });

  it("bez radnji nema stupaca, a dulji raspon se skrati na zadnje dane i to kaže", () => {
    expect(actionsPerDay([])).toEqual({ bars: [], cut: false });
    const long = actionsPerDay(rows("2026-01-01T10:00:00.000Z", "2026-03-31T10:00:00.000Z"));
    expect(long.cut).toBe(true);
    expect(long.bars).toHaveLength(CHART_DAYS);
    expect(long.bars.reduce((sum, bar) => sum + bar.value, 0)).toBe(1);
  });
});
