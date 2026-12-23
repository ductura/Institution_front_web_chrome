import { describe, expect, it } from "vitest";

import { readActionLog } from "./read";
import { actionsPerDay, askedName, CHART_DAYS, isNameTooShort, NO_FILTER, pageOf, rowsOf } from "./view";

const baseUrl = "https://ductura.example.invalid";
const first = { filter: NO_FILTER, page: 1 };
const demo = {
  page: 1, pageSize: 50, total: 2,
  entries: [
    { at: "2026-11-20T09:00:00.000Z", actorRole: "institution_admin", action: "rule_published", subjectRole: null, outcome: "completed", actorName: "Ana Ogledna" },
    { at: "2026-11-22T10:30:00.000Z", actorRole: "operator", action: "role_confirmed", subjectRole: "teacher", outcome: "completed", actorName: null },
  ],
} as const;

describe("dnevnik radnji (NF-7 OA-3)", () => {
  it("čita samo stranicu dnevnika iz ugovora, bez filtra i bez upita, i vraća netaknute zapise", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}${new URL(String(url)).search}`); return Response.json(demo); };
    await expect(readActionLog(first, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", data: { entries: demo.entries, total: 2 } });
    expect(calls).toEqual(["GET /api/v1/institution/admin-actions-v2/page"]);
  });

  it("prazan zapis je ishod 'prazno', ne greška", async () => {
    const empty = { entries: [], page: 1, pageSize: 50, total: 0 };
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json(empty) })).resolves.toEqual({ kind: "ready", data: { entries: [], total: 0 } });
  });

  it.each([401, 403])("odgovor %s je 'nema ovlasti'", async (status) => {
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("greška poslužitelja, mreže ili odgovor izvan ugovora je 'nedostupno'", async () => {
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ error: "unavailable" }, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ ...demo, entries: [{ ...demo.entries[0], studentName: "x" }] }) })).resolves.toEqual({ kind: "unavailable" });
    const { actorName: _name, ...nameless } = demo.entries[0];
    await expect(readActionLog(first, { baseUrl, fetchImpl: async () => Response.json({ ...demo, entries: [nameless] }) })).resolves.toEqual({ kind: "unavailable" });
  });

  it("redovi idu od najnovijeg, s ulogama riječima", () => {
    const rows = rowsOf(demo.entries);
    expect(rows.map((r) => [r.action, r.actor, r.subject])).toEqual([
      ["Uloga potvrđena", "operater", "nastavnik"],
      ["Pravilo objavljeno", "Ana Ogledna (administrator fakulteta)", "—"],
    ]);
  });

  it("ime izvršitelja ide uz ulogu; bez imena (null ili prazno) ostaje samo uloga", () => {
    const rows = rowsOf([
      { at: "2026-11-23T09:00:00.000Z", actorRole: "institution_admin", action: "hold_placed", subjectRole: null, outcome: "completed", actorName: "Ana Ogledna" },
      { at: "2026-11-22T09:00:00.000Z", actorRole: "operator", action: "hold_released", subjectRole: null, outcome: "completed", actorName: null },
      { at: "2026-11-21T09:00:00.000Z", actorRole: "registry_clerk", action: "export_requested", subjectRole: null, outcome: "completed", actorName: "   " },
    ]);
    expect(rows.map((r) => r.actor)).toEqual(["Ana Ogledna (administrator fakulteta)", "operater", "referada"]);
  });

  it.each([
    ["bez filtra", NO_FILTER, 1, {}],
    ["vrsta", { ...NO_FILTER, what: "roster_import_confirmed" }, 1, { action: "roster_import_confirmed" }],
    ["uloga", { ...NO_FILTER, role: "operator" }, 1, { actorRole: "operator" }],
    ["ime, bez razmaka na rubovima", { ...NO_FILTER, name: " Đuro Čakić " }, 1, { actorName: "Đuro Čakić" }],
    ["ime doslovno, i znakovi % _ \\", { ...NO_FILTER, name: "a%_\\" }, 1, { actorName: "a%_\\" }],
    ["jedan znak imena se ne šalje", { ...NO_FILTER, name: "a" }, 1, {}],
    ["sve zajedno, druga stranica", { what: "hold_placed", role: "registry_clerk", name: "an" }, 2, { action: "hold_placed", actorRole: "registry_clerk", actorName: "an", page: "2" }],
  ])("ARH-S9d: filtri idu poslužitelju: %s", async (_title, filter, page, sent) => {
    let query: Record<string, string> | null = null;
    const fetchImpl = async (url: URL | RequestInfo) => { query = Object.fromEntries(new URL(String(url)).searchParams); return Response.json({ ...demo, page }); };
    await expect(readActionLog({ filter, page }, { baseUrl, fetchImpl })).resolves.toMatchObject({ kind: "ready", data: { total: 2 } });
    expect(query).toEqual(sent);
  });

  it("ARH-S9d: ime se traži od dva znaka; razmaci, naglasci i upravljački znakovi se ne broje", () => {
    for (const enough of ["an", "Đu", "č š", "  an  ", "a.", "c\u030cs"]) expect([enough, askedName(enough), isNameTooShort(enough)]).toEqual([enough, enough.trim(), false]);
    for (const short of ["a", " č ", "c\u030c", "a\u0301\u0302", "a\u0007", "\u0301\u0302", "a\u00b4"]) expect([short, askedName(short), isNameTooShort(short)]).toEqual([short, "", true]);
    for (const none of ["", "   "]) expect([askedName(none), isNameTooShort(none)]).toEqual(["", false]);
    expect(askedName("an\u0007a")).toBe("an a");
  });

  it("stranice: 25 po stranici, broj izvan raspona se steže, prazan popis je jedna prazna stranica", () => {
    expect(pageOf(60, 1)).toEqual({ page: 1, pages: 3, from: 1, to: 25 });
    expect(pageOf(60, 3)).toEqual({ page: 3, pages: 3, from: 51, to: 60 });
    expect(pageOf(60, 99).page).toBe(3);
    expect(pageOf(60, -4).page).toBe(1);
    expect(pageOf(60, Number.NaN).page).toBe(1);
    expect(pageOf(0, 5)).toEqual({ page: 1, pages: 1, from: 0, to: 0 });
  });

  it("ARH-S9d: ukupan broj je poslužiteljev, a stranica iza zadnje je 'nema je više'", async () => {
    const read = (response: () => Response) => readActionLog({ filter: NO_FILTER, page: 2 }, { baseUrl, fetchImpl: async () => response() });
    await expect(read(() => Response.json({ ...demo, page: 2, total: 52 }))).resolves.toEqual({ kind: "ready", data: { entries: demo.entries, total: 52 } });
    await expect(read(() => Response.json({ error: "not_found" }, { status: 404 }))).resolves.toEqual({ kind: "gone" });
  });
});

describe("radnje po danu (OP-EKRAN-DNEVNIK)", () => {
  const rows = (...times: string[]) => rowsOf(times.map((at) => ({ at, actorRole: "operator" as const, action: "hold_placed" as const, subjectRole: null, outcome: "completed" as const, actorName: null })));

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
