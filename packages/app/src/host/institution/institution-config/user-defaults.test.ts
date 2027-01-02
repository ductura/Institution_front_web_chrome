import { describe, expect, it, vi } from "vitest";

import { buildFacultyRows, buildRows, checkDefault, isChanged, nextRowIndex, readUserDefaults, rowAria, saveUserDefault, type UserDefaultRow } from "./user-defaults";

const baseUrl = "https://ductura.example.invalid";
const entry = (key: string, kind: "boolean" | "integer" | "enum", levels: string[], extra: object = {}) => ({ key, kind, levels, default: kind === "boolean" ? false : kind === "integer" ? 1 : "a", ...extra });
const catalogue = { keys: [entry("reading.font_size", "integer", ["personal", "institution"], { min: 1, max: 5 }), entry("sound.on", "boolean", ["personal", "institution"]), entry("ops.limit", "integer", ["institution"]), entry("theme.mode", "enum", ["personal", "institution"], { values: ["a", "b"] })] };
const stamp = "2026-12-01T10:00:00.000Z";
const level = { level: "institution", course: null, inherited: [], values: [{ key: "sound.on", value: true, bound: { locked: true }, updatedAt: stamp }] };
const err = (status: number) => Response.json({ error: "x", code: "x", messageKey: "errors.x", status }, { status });
const rowOf = (over: Partial<UserDefaultRow> = {}): UserDefaultRow => ({ key: "reading.font_size", kind: "integer", group: null, builtIn: 1, value: null, locked: false, options: null, min: 1, max: 5, range: { min: null, max: null }, ownValues: { kind: "unavailable" }, ...over });

describe("zadane postavke korisnika: čitanje", () => {
  it.each(["harvard", "iso690"])("slanje %s traži potvrdu kataloga", async (style) => {
    const row = rowOf({ key: "citation.style", kind: "enum", options: ["apa"] });
    const fetchImpl = vi.fn();
    expect(checkDefault(row, "apa")).toBe(true);
    expect(checkDefault({ ...row, options: ["apa", style] }, style)).toBe(true);
    expect(checkDefault({ ...row, options: ["apa", "mla"] }, "mla")).toBe(false);
    expect(checkDefault(row, style)).toBe(false);
    await expect(saveUserDefault(row, style, false, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("pokazuje samo osobne ključeve, s početnom vrijednošću i zaključanošću", () => {
    const rows = buildRows(catalogue as never, level as never);
    expect(rows.map((r) => r.key)).toEqual(["reading.font_size", "sound.on", "theme.mode"]);
    expect(rows.find((r) => r.key === "sound.on")).toMatchObject({ value: true, locked: true });
    expect(rows.find((r) => r.key === "reading.font_size")).toMatchObject({ value: null, locked: false, min: 1, max: 5 });
  });
  it("broj korisnika s vlastitom vrijednošću nije nula dok ugovor ne postoji", () => {
    for (const r of buildRows(catalogue as never, level as never)) expect(r.ownValues).toEqual({ kind: "unavailable" });
  });
  it("postavke fakulteta: vlastita vrijednost, pa naslijeđena, pa ugrađena; ključa kojeg nema u katalogu nema ni u popisu", () => {
    const style = { keys: [entry("citation.style", "enum", ["institution"], { values: ["a", "b", "c"] })] };
    const read = (values: object[], inherited: object[]) => buildFacultyRows(style as never, { ...level, values, inherited } as never);
    const above = (bound: object | null) => [{ key: "citation.style", value: "b", source: "system", bound }];
    expect(read([], [])).toMatchObject([{ key: "citation.style", value: null, effective: "a", lockedAbove: false }]);
    expect(read([], above({ locked: true }))).toMatchObject([{ value: null, effective: "b", lockedAbove: true }]);
    expect(read([{ key: "citation.style", value: "c", bound: null, updatedAt: stamp }], above(null))).toMatchObject([{ value: "c", effective: "c", lockedAbove: false }]);
    expect(buildFacultyRows(catalogue as never, level as never)).toEqual([]);
  });
  it("čita katalog i razinu ustanove kroz zajednički klijent", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (url) => Response.json(String(url).includes("catalogue") ? catalogue : level));
    const read = await readUserDefaults({ baseUrl, fetchImpl });
    expect(read.kind).toBe("ready");
    expect(fetchImpl.mock.calls.map((c) => String(c[0])).sort()).toEqual([`${baseUrl}/api/v1/settings/catalogue`, `${baseUrl}/api/v1/settings/values?level=institution`]);
  });
  it.each([401, 403, 404])("odgovor %s na razinu znači da je ne vidi, ne prazan popis", async (status) => {
    const fetchImpl = async (url: unknown) => (String(url).includes("catalogue") ? Response.json(catalogue) : err(status));
    await expect(readUserDefaults({ baseUrl, fetchImpl })).resolves.toEqual({ kind: "denied" });
  });
  it("greška poslužitelja, tuđa razina i prekid mreže su nedostupno", async () => {
    await expect(readUserDefaults({ baseUrl, fetchImpl: async () => err(503) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readUserDefaults({ baseUrl, fetchImpl: async (u) => Response.json(String(u).includes("catalogue") ? catalogue : { ...level, level: "personal" }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readUserDefaults({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });
});

describe("zadane postavke korisnika: spremanje", () => {
  it("provjera prije slanja poštuje vrstu, granice i popis vrijednosti", () => {
    expect(checkDefault(rowOf(), 3)).toBe(true);
    expect(checkDefault(rowOf(), 6)).toBe(false);
    expect(checkDefault(rowOf(), 1.5)).toBe(false);
    expect(checkDefault(rowOf({ kind: "boolean" }), "da")).toBe(false);
    expect(checkDefault(rowOf({ kind: "enum", options: ["a"] }), "b")).toBe(false);
    expect(checkDefault(rowOf(), null)).toBe(true);
  });
  it("čita raspon retka ustanove i šalje ga natrag nepromijenjen", async () => {
    const ranged = { ...level, values: [{ key: "reading.font_size", value: 3, bound: { min: 2, max: 4 }, updatedAt: stamp }] };
    const row = buildRows(catalogue as never, ranged as never).find((r) => r.key === "reading.font_size")!;
    expect(row).toMatchObject({ locked: false, range: { min: 2, max: 4 } });
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ key: row.key, value: 3, bound: { min: 2, max: 4 }, changed: false }));
    await saveUserDefault(row, 3, false, { baseUrl, fetchImpl });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body))).toMatchObject({ min: 2, max: 4, locked: false });
    await saveUserDefault(row, null, false, { baseUrl, fetchImpl });
    expect(JSON.parse(String(fetchImpl.mock.calls[1]![1]!.body))).toMatchObject({ value: null, min: 2, max: 4 });
  });
  it("šalje razinu ustanove s vrijednošću i zaključavanjem", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ key: "reading.font_size", value: 3, bound: { locked: true }, changed: true }));
    await expect(saveUserDefault(rowOf(), 3, true, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "saved", changed: true });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body))).toEqual({ level: "institution", course: null, key: "reading.font_size", value: 3, locked: true, min: null, max: null });
  });
  it("neispravan ulaz i zaključavanje bez vrijednosti ne idu na poslužitelj", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    await expect(saveUserDefault(rowOf(), 99, false, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "invalid" });
    await expect(saveUserDefault(rowOf(), null, true, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "invalid" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it.each([[404, "denied"], [409, "bound"], [422, "invalid"], [403, "unavailable"], [503, "unconfirmed"]])("odgovor %s je %s", async (status, kind) => {
    await expect(saveUserDefault(rowOf(), 2, false, { baseUrl, fetchImpl: async () => err(status) })).resolves.toEqual({ kind });
  });
  it("prekid mreže i nečitljiv uspjeh nisu potvrda", async () => {
    await expect(saveUserDefault(rowOf(), 2, false, { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unconfirmed" });
    await expect(saveUserDefault(rowOf(), 2, false, { baseUrl, fetchImpl: async () => new Response("not json", { status: 200 }) })).resolves.toEqual({ kind: "unconfirmed" });
    // Declared JSON that does not parse has no status of its own, and is just as unknown.
    await expect(saveUserDefault(rowOf(), 2, false, { baseUrl, fetchImpl: async () => new Response("{", { status: 200, headers: { "content-type": "application/json" } }) })).resolves.toEqual({ kind: "unconfirmed" });
  });
  it("izmjena se prepoznaje po vrijednosti i zaključavanju", () => {
    expect(isChanged(rowOf(), null, false)).toBe(false);
    expect(isChanged(rowOf({ value: 2 }), 2, true)).toBe(true);
  });
});

describe("zadane postavke korisnika: tipkovnica i ARIA", () => {
  it("strelice, Home i End kreću se po popisu i ne izlaze iz njega", () => {
    expect(nextRowIndex("ArrowDown", 0, 3)).toBe(1);
    expect(nextRowIndex("ArrowDown", 2, 3)).toBe(2);
    expect(nextRowIndex("ArrowUp", 0, 3)).toBe(0);
    expect(nextRowIndex("Home", 2, 3)).toBe(0);
    expect(nextRowIndex("End", 0, 3)).toBe(2);
    expect(nextRowIndex("a", 0, 3)).toBeNull();
    expect(nextRowIndex("ArrowDown", 0, 0)).toBeNull();
  });
  it("stanje i broj su riječima, bez imena; nepoznat broj nije nula", () => {
    const say = { locked: "zaključano", open: "otključano", countUnknown: "broj nije dostupan", count: (n: number) => `${n} korisnika` };
    expect(rowAria(rowOf({ locked: true }), say)).toMatchObject({ lockState: "zaključano", ownValues: "broj nije dostupan", "aria-checked": true });
    expect(rowAria(rowOf({ ownValues: { kind: "known", users: 0 } }), say).ownValues).toBe("0 korisnika");
  });
});
