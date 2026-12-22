import { describe, expect, it } from "vitest";

import { readActionLog } from "./read";
import { filterRows, NO_FILTER, pageOf, rowsOf } from "./view";

const baseUrl = "https://ductura.example.invalid";
const first = { filter: NO_FILTER, page: 1 };
const demo = {
  truncated: false,
  entries: [
    { at: "2026-11-20T09:00:00.000Z", actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed" },
    { at: "2026-11-22T10:30:00.000Z", actorRole: "operator", action: "role_confirmed", subjectRole: "teacher", outcome: "completed" },
  ],
} as const;

describe("dnevnik radnji (NF-7 OA-3)", () => {
  it("čita samo zapis iz ugovora i vraća ga od najnovijeg, netaknute zapise", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}`); return Response.json(demo); };
    await expect(readActionLog(first, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: { entries: [demo.entries[1], demo.entries[0]], total: 2, cutTo: null } });
    expect(calls).toEqual(["GET /api/v1/institution/admin-actions"]);
  });

  it("prazan zapis je ishod 'prazno', ne greška", async () => {
    const empty = { entries: [], truncated: false };
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json(empty) })).resolves.toEqual({ kind: "ready", data: { entries: [], total: 0, cutTo: null } });
  });

  it.each([401, 403])("odgovor %s je 'nema ovlasti'", async (status) => {
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("greška poslužitelja, mreže ili odgovor izvan ugovora je 'nedostupno'", async () => {
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ error: "unavailable" }, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ ...demo, entries: [{ ...demo.entries[0], studentName: "x" }] }) })).resolves.toEqual({ kind: "unavailable" });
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
    expect(pageOf(60, 1)).toEqual({ page: 1, pages: 3, from: 1, to: 25 });
    expect(pageOf(60, 3)).toEqual({ page: 3, pages: 3, from: 51, to: 60 });
    expect(pageOf(60, 99).page).toBe(3);
    expect(pageOf(60, -4).page).toBe(1);
    expect(pageOf(60, Number.NaN).page).toBe(1);
    expect(pageOf(0, 5)).toEqual({ page: 1, pages: 1, from: 0, to: 0 });
  });

  it("ARH-S9d: jedna stranica čitanja je 50 zapisa, a ukupan broj vrijedi za cijeli filtar", async () => {
    const entries = Array.from({ length: 60 }, (_, n) => ({
      ...demo.entries[0], at: `2026-11-20T09:${String(n).padStart(2, "0")}:00.000Z`, action: n < 5 ? "hold_placed" : "rule_published",
    }));
    const read = (page: number, what = "") => readActionLog({ filter: { ...NO_FILTER, what }, page }, { baseUrl, fetchImpl: async () => Response.json({ entries, truncated: true }) });
    const one = await read(1);
    expect(one).toMatchObject({ kind: "ready", data: { total: 60, cutTo: 60 } });
    expect(one.kind === "ready" && one.data.entries.map((e) => e.at)).toEqual(entries.slice(10).reverse().map((e) => e.at));
    const two = await read(2);
    expect(two.kind === "ready" && two.data.entries.map((e) => e.at)).toEqual(entries.slice(0, 10).reverse().map((e) => e.at));
    await expect(read(3)).resolves.toEqual({ kind: "gone" });
    await expect(read(1, "hold_placed")).resolves.toMatchObject({ kind: "ready", data: { total: 5 } });
    await expect(read(2, "hold_placed")).resolves.toEqual({ kind: "gone" });
  });
});
