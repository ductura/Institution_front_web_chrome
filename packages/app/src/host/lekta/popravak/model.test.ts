import { describe, expect, it } from "vitest";

import { MAX_FILE_MB, problemOf, repairedName, runPlan, runRepair, type Door, type Plan } from "./model";

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
const FONT = "Dominantni font";
const item = { ruleId: "r1", fixerId: "margins-fixer", label: "Margine", params: {} };
const plan: Plan = { score: 60, items: [item] };
const report = (score: number | null) => ({ score }) as never;
const door = (over: Partial<Door> = {}): Door => ({
  profiles: () => [],
  plan: async () => ({ report: report(60), items: [item] }),
  apply: async () => ({ docxBytes: new Uint8Array([1]), changelog: [{ ruleId: "r1", fixerId: "margins-fixer", beforeLabel: "a", afterLabel: "b" }], skipped: [], skippedReasons: {} }),
  cancel: () => false,
  cancelled: (e) => e instanceof Error && e.name === "AnalysisCancelledError",
  ...over,
});

describe("popravak model", () => {
  it("names what stops the run before anything is read", () => {
    expect(problemOf(null, "p")).toEqual({ kind: "noFile" });
    expect(problemOf(file("rad.pdf"), "p")).toEqual({ kind: "notDocx", fileName: "rad.pdf" });
    expect(problemOf(file("rad.docx", (MAX_FILE_MB + 1) * 1024 * 1024), "p")).toEqual({ kind: "tooBig", fileName: "rad.docx" });
    expect(problemOf(file("rad.docx"), "")).toEqual({ kind: "noProfile" });
    expect(problemOf(file("RAD.DOCX"), "p")).toBeNull();
  });
  it("never names the repaired copy like the original", () => {
    expect(repairedName("rad.docx", "-popravljeno")).toBe("rad-popravljeno.docx");
    expect(repairedName(".docx", "-popravljeno")).toBe("rad-popravljeno.docx");
  });
  it("plans through Lekta, and says too long or failed, and drops a stopped run", async () => {
    expect(await runPlan(file("r.docx"), "p", door())).toEqual({ status: "planned", plan: { ...plan, report: report(60) } });
    expect(await runPlan(file("r.docx"), "p", door({ plan: async () => { throw new Error("istek"); } }))).toEqual({ status: "tooLong" });
    expect(await runPlan(file("r.docx"), "p", door({ plan: async () => { throw new Error("kvar"); } }))).toEqual({ status: "failed" });
    expect(await runPlan(file("r.docx"), "p", door(), () => {}, () => false)).toBeNull();
  });
  it("repairs a copy and measures the score again; a failed second measure is not a failed repair", async () => {
    const calls: string[] = [];
    const ok = await runRepair(file("r.docx"), "p", plan, door({ plan: async () => ({ report: report(75), items: [] }) }), () => true, () => calls.push("again"));
    expect(ok).toMatchObject({ status: "repaired", view: { changed: ["Margine"], before: 60, after: 75, skipped: 0 } });
    expect(calls).toEqual(["again"]);
    const noScore = await runRepair(file("r.docx"), "p", plan, door({ plan: async () => { throw new Error("kvar"); } }));
    expect(noScore).toMatchObject({ status: "repaired", view: { after: null } });
  });
  it("says what the second check found solved, unsolved and broken; no second check, no claim", async () => {
    const check = (id: string, title: string, pass: boolean) => ({ id, title, status: pass ? "pass" : "fail", earned: pass ? 2 : 0, max: 2, category: "Oblik", detail: "" });
    const state = (margins: boolean, font: boolean, spacing: boolean) => ({ score: 50, checks: [check("page.margins", "Margine dokumenta", margins), check("format.font.dominant", FONT, font), check("format.spacing.body", "Prored osnovnog teksta", spacing)] }) as never;
    const items = [{ ...item, matchKeys: ["Margine dokumenta"] }, { ruleId: "r2", fixerId: "font-fixer", label: "Font", params: {}, matchKeys: [FONT] }];
    const run = (after: Partial<Door>) => runRepair(file("r.docx"), "p", { score: 50, items, report: state(false, false, true) }, door(after));
    expect(await run({ plan: async () => ({ report: state(true, false, false), items: [] }) }))
      .toMatchObject({ view: { checked: { resolved: ["Margine dokumenta"], unresolved: [FONT], broken: ["Prored osnovnog teksta"] } } });
    expect(await run({ plan: async () => { throw new Error("kvar"); } })).toMatchObject({ view: { checked: null } });
  });
  it("offers nothing when nothing changed, when the package would not be sound or when the repair broke", async () => {
    expect(await runRepair(file("r.docx"), "p", plan, door({ apply: async () => ({ docxBytes: new Uint8Array(), changelog: [], skipped: ["r1"], skippedReasons: {} }) }))).toEqual({ status: "nothing" });
    const integrity = await runRepair(file("r.docx"), "p", plan, door({ apply: async () => ({ docxBytes: new Uint8Array(), changelog: [], skipped: [], skippedReasons: {}, integrityFailure: { part: "word/document.xml", problem: "kvar" } }) }));
    expect(integrity).toEqual({ status: "integrity", problem: "kvar" });
    expect(await runRepair(file("r.docx"), "p", plan, door({ apply: async () => { throw new Error("x"); } }))).toEqual({ status: "failed" });
    expect(await runRepair(file("r.docx"), "p", plan, door(), () => false)).toBeNull();
  });
});
