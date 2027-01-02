import { describe, expect, it } from "vitest";

import { facultyRulesOf, readFormatRules, rulesOf } from "./format-rules-port";

const BODY = { wordMin: null, wordMax: 3000, minSources: 3, requiredSections: ["Uvod"], citationStyle: "fpzg", font: null, size: null, spacing: null };

describe("readFormatRules", () => {
  it("reads the rules and refuses a body that is not the contract's", async () => {
    expect(await readFormatRules("a-1", async () => ({ ok: true, body: BODY }))).toEqual({ kind: "ready", rules: BODY, faculty: null });
    for (const bad of [{}, null, { ...BODY, citationStyle: "mla" }, { ...BODY, citationStyle: null }, { ...BODY, minSources: -1 }, { ...BODY, requiredSections: [""] }, { ...BODY, wordMax: 0 }]) {
      expect(rulesOf(bad)).toBeNull();
      expect(await readFormatRules("a-1", async () => ({ ok: true, body: bad }))).toEqual({ kind: "unavailable" });
    }
  });
  it.each(["fpzg", "apa", "chicago", "ieee", "vancouver", "fusnote", "harvard", "iso690"])("takes the style %s of the work", (citationStyle) => {
    expect(rulesOf({ ...BODY, citationStyle })).toEqual({ ...BODY, citationStyle });
  });
  it("tells another's assignment (404), a ended session (401) and a failure apart", async () => {
    expect(await readFormatRules("tuđe", async () => ({ ok: false, status: 404 }))).toEqual({ kind: "notFound" });
    expect(await readFormatRules("a-1", async () => ({ ok: false, status: 401 }))).toEqual({ kind: "signIn" });
    expect(await readFormatRules("a-1", async () => ({ ok: false, status: 503 }))).toEqual({ kind: "unavailable" });
    expect(await readFormatRules("a-1", async () => { throw new Error("mrežna greška"); })).toEqual({ kind: "unavailable" });
  });
});

const FACULTY = { profileId: "izmisljeni-fakultet", packageVersion: "1.0.0", citationStyle: null, rules: [{ ruleId: "r-1", label: "Margine", category: "layout", value: "2,5 cm", status: "unverified" }] };

describe("facultyRulesOf", () => {
  it("reads the package and keeps an unverified rule unverified", async () => {
    expect(facultyRulesOf({ ...BODY, facultyRules: FACULTY })).toEqual(FACULTY);
    const read = await readFormatRules("a-1", async () => ({ ok: true, body: { ...BODY, facultyRules: FACULTY } }));
    expect(read).toMatchObject({ kind: "ready", faculty: { rules: [{ status: "unverified" }] } });
  });
  it("reads the lines of a table, and takes a value it does not know as none", () => {
    for (const tableLines of ["grid", "three"]) expect(facultyRulesOf({ ...BODY, facultyRules: { ...FACULTY, tableLines } })).toEqual({ ...FACULTY, tableLines });
    for (const tableLines of [null, "", "two", 3]) expect(facultyRulesOf({ ...BODY, facultyRules: { ...FACULTY, tableLines } })).toEqual(FACULTY);
  });
  it("is null when absent or not the contract's shape, without failing the base rules", async () => {
    for (const bad of [undefined, null, {}, { ...FACULTY, profileId: "Loš ID" }, { ...FACULTY, packageVersion: "1" }, { ...FACULTY, rules: "x" }, { ...FACULTY, rules: [{ ...FACULTY.rules[0], status: "maybe" }] }, { ...FACULTY, rules: [{ ...FACULTY.rules[0], label: "" }] }]) {
      expect(facultyRulesOf({ ...BODY, facultyRules: bad })).toBeNull();
    }
    expect(await readFormatRules("a-1", async () => ({ ok: true, body: { ...BODY, facultyRules: { ...FACULTY, rules: 5 } } }))).toEqual({ kind: "ready", rules: BODY, faculty: null });
  });
});
