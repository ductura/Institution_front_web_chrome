import { describe, expect, it } from "vitest";

import { LEKTA, defaultUnit, problemOf, profilesOfUnit, runReport, toView, unitsOf, withUniversity, type Door, type LektaReport, type ReportProfileInfo } from "./model";

// WEB-LEKTA-DOCX: invented profiles and reports only.
const P = (id: string, unitId: string, status: string, programs: string[] = [id]): ReportProfileInfo => ({ id, unitId, unitName: `Ustanova ${unitId}`, university: "", programs, workTypes: ["final"], status });
const PROFILES = [P("b-1", "b", "partial", ["Zeta"]), P("a-1", "a", "research"), P("b-2", "b", "verified", ["Alfa"]), P("b-3", "b", "verified", ["Beta"])];

const report = (over: Partial<LektaReport> = {}): LektaReport => ({
  profile: "Ogledni profil", score: 82, file: { name: "rad.docx", size: 10 },
  checks: [
    { category: "structure", title: "Uvod", status: "pass", earned: 5, max: 5, scored: true, detail: "ima" },
    { category: "citations", title: "Literatura", status: "informational", earned: 0, max: 0, scored: false, detail: "Informativno" },
  ],
  issues: [
    { severity: "info", category: "x", title: "Napomena", detail: "d", where: "" },
    { severity: "error", category: "x", title: "Greška", detail: "d", where: "Odlomak 3" },
    { severity: "warning", category: "x", title: "Upozorenje", detail: "d" },
  ],
  categories: { structure: { earned: 5, max: 5 } },
  stats: { words: 120, paragraphs: 9, headings: 3, references: 2, footnotes: 0, tables: 1, images: 0 },
  details: {},
  ...over,
});

describe("problemOf", () => {
  const docx = (name: string, size = 10) => new File([new Uint8Array(size)], name);
  it("names what stops the report before anything is opened", () => {
    expect(problemOf(null, "a-1")).toEqual({ kind: "noFile" });
    expect(problemOf(docx("rad.pdf"), "a-1")).toEqual({ kind: "notDocx", fileName: "rad.pdf" });
    expect(problemOf(docx("rad.docx.txt"), "a-1")).toEqual({ kind: "notDocx", fileName: "rad.docx.txt" });
    expect(problemOf(Object.defineProperty(docx("rad.docx"), "size", { value: 26 * 1024 * 1024 }), "a-1")).toEqual({ kind: "tooBig", fileName: "rad.docx" });
    expect(problemOf(docx("rad.docx"), "")).toEqual({ kind: "noProfile" });
    expect(problemOf(docx("RAD.DOCX"), "a-1")).toBeNull();
  });
});

describe("profiles", () => {
  it("lists every unit once, by name, and its profiles verified first, then by study", () => {
    expect(unitsOf(PROFILES).map((u) => u.id)).toEqual(["a", "b"]);
    expect(profilesOfUnit(PROFILES, "b").map((p) => p.id)).toEqual(["b-2", "b-3", "b-1"]);
    expect(profilesOfUnit(PROFILES, "nema")).toEqual([]);
  });
  it("starts at the first unit with a verified profile", () => {
    expect(defaultUnit(PROFILES)).toBe("b");
    expect(defaultUnit([P("a-1", "a", "research")])).toBe("a");
    expect(defaultUnit([])).toBe("");
  });
  it("reads the real registry of Lekta", () => {
    const real = LEKTA.profiles();
    expect(real.length).toBeGreaterThan(400);
    expect(profilesOfUnit(real, defaultUnit(real))[0]?.status).toBe("verified");
  });
});

describe("toView", () => {
  it("puts findings worst first and counts what it does not show", () => {
    const view = toView(report());
    expect(view.findings.map((f) => f.severity)).toEqual(["error", "warning", "info"]);
    expect(view.findingsTotal).toBe(3);
    expect(view.categories).toEqual([{ key: "structure", earned: 5, max: 5 }]);
    expect(view.stats.find((s) => s.key === "words")?.value).toBe(120);
    expect(view.checks[1]).toMatchObject({ scored: false, max: 0 });
    const many = toView(report({ issues: Array.from({ length: 130 }, (_, i) => ({ severity: "warning", category: "x", title: `n${i}`, detail: "" })) }));
    expect(many.findings).toHaveLength(100);
    expect(many.findingsTotal).toBe(130);
  });
  it("joins Lekta's parts of a sentence without a middle dot", () => {
    const dot = String.fromCharCode(0xb7);
    const view = toView({ ...report({ issues: [{ severity: "info", category: "x", title: "n", detail: `Prvo. ${dot} Drugo.` }] }), profile: `Fakultet ${dot} diplomski` });
    expect([view.profile, view.findings[0]?.detail]).toEqual(["Fakultet, diplomski", "Prvo. Drugo."]);
  });
  it("keeps a missing score as null, never as 0", () => {
    expect(toView(report({ score: null })).score).toBeNull();
  });
});

describe("runReport", () => {
  const door = (analyze: Door["analyze"]): Door => ({ profiles: () => PROFILES, analyze, cancel: () => true, cancelled: (e) => (e as Error).name === "AnalysisCancelledError" });
  const file = new File(["x"], "rad.docx");
  it("gives the view of a finished report and passes progress on", async () => {
    const seen: number[] = [];
    const out = await runReport(file, "a-1", door(async (_f, _p, on) => { on(40, "Čitam"); return report(); }), (p) => seen.push(p));
    expect(out).toMatchObject({ status: "done", view: { score: 82 } });
    expect(seen).toEqual([40]);
  });
  it("tells a time limit from a damaged file, and a stopped run returns nothing", async () => {
    const fail = (e: Error) => door(async () => { throw e; });
    expect(await runReport(file, "a-1", fail(new Error("Analiza je trajala predugo i prekinuta je.")))).toEqual({ status: "tooLong" });
    expect(await runReport(file, "a-1", fail(new Error("kriva zip datoteka")))).toEqual({ status: "failed" });
    expect(await runReport(file, "a-1", fail(Object.assign(new Error("x"), { name: "AnalysisCancelledError" })))).toBeNull();
    expect(await runReport(file, "a-1", door(async () => report()), undefined, () => false)).toBeNull();
  });
});

describe("withUniversity", () => {
  it("names the university beside the faculty, once", () => {
    expect(withUniversity("Ekonomski fakultet", "Sveučilište u Zagrebu")).toBe("Ekonomski fakultet, Sveučilište u Zagrebu");
    expect(withUniversity("Sveučilište Sjever", "Sveučilište Sjever")).toBe("Sveučilište Sjever");
    expect(withUniversity("nepoznat", "")).toBe("nepoznat");
  });
});
