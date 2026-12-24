import { describe, expect, it, vi } from "vitest";

import * as model from "../../lekta/popravak/model";
import type { RulesRead } from "../format-check/format-rules-port";
import { planImportRepair, repairImport, type Steps } from "./run";

const ready = (profileId: string): RulesRead => ({
  kind: "ready",
  rules: {} as never,
  faculty: { profileId, packageVersion: "1", citationStyle: null, rules: [] },
});
const item = { ruleId: "r1", fixerId: "margins-fixer", label: "Margine", params: {} };
const changed = { docxBytes: new Uint8Array([1, 2]), changelog: [{ ruleId: "r1", fixerId: "margins-fixer", beforeLabel: "a", afterLabel: "b" }], skipped: [], skippedReasons: {} };

function steps(door: Partial<model.Door> = {}, over: Partial<Steps> = {}) {
  const LEKTA = {
    profiles: () => [{ id: "p1" }],
    plan: vi.fn(async () => ({ report: { score: 60 }, items: [item] })),
    apply: vi.fn(async () => changed),
    cancel: vi.fn(() => true),
    cancelled: () => false,
    ...door,
  } as unknown as model.Door;
  const lekta = vi.fn(async () => ({ ...model, LEKTA }));
  const all: Steps = { enabled: async () => "on", rules: async () => ready("p1"), lekta, ...over };
  return { all, LEKTA, lekta };
}
const docx = (name = "rad.docx") => new File(["x"], name);
const work = { assignmentId: "a1" };
const signal = () => new AbortController().signal;
const plan = { profileId: "p1", plan: { score: 60, items: [item], report: { score: 60 } as never } };

describe("planImportRepair", () => {
  it("plans with the assignment's profile", async () => {
    const { all, LEKTA } = steps();
    const file = docx();
    expect(await planImportRepair(file, work, signal(), all)).toEqual({ kind: "ready", ...plan });
    expect(LEKTA.plan).toHaveBeenCalledWith(file, "p1", expect.any(Function), expect.any(Function));
  });
  it("opens nothing while the faculty's switch is not on", async () => {
    for (const state of ["off", "signedOut", "unavailable"] as const) {
      const rules = vi.fn(async () => ready("p1"));
      const { all, lekta } = steps({}, { enabled: async () => state, rules });
      expect(await planImportRepair(docx(), work, signal(), all)).toEqual({ kind: state });
      expect(lekta).not.toHaveBeenCalled();
      expect(rules).not.toHaveBeenCalled();
    }
  });
  it("never guesses a profile and refuses other files", async () => {
    const { all, LEKTA } = steps();
    expect(await planImportRepair(docx(), {}, signal(), all)).toEqual({ kind: "noProfile" });
    expect(await planImportRepair(docx(), work, signal(), { ...all, rules: async () => ready("p2") })).toEqual({ kind: "noProfile" });
    expect(await planImportRepair(docx(), work, signal(), { ...all, rules: async () => ({ kind: "signIn" }) as RulesRead })).toEqual({ kind: "signedOut" });
    expect(await planImportRepair(docx("rad.odt"), work, signal(), all)).toEqual({ kind: "notDocx" });
    const big = docx();
    Object.defineProperty(big, "size", { value: 1e12 });
    expect(await planImportRepair(big, work, signal(), all)).toEqual({ kind: "tooBig" });
    expect(LEKTA.plan).not.toHaveBeenCalled();
  });
  it("tells an empty plan and a failure apart, and stops when asked", async () => {
    const empty = steps({ plan: async () => ({ report: { score: 100 } as never, items: [] }) });
    expect(await planImportRepair(docx(), work, signal(), empty.all)).toEqual({ kind: "nothing" });
    const broken = steps({ plan: async () => { throw new Error("x"); } });
    expect(await planImportRepair(docx(), work, signal(), broken.all)).toEqual({ kind: "failed" });
    const stop = new AbortController();
    const stopped = steps({ plan: async () => { stop.abort(); return { report: { score: 1 } as never, items: [item] }; } });
    expect(await planImportRepair(docx(), work, stop.signal, stopped.all)).toBeNull();
    expect(stopped.LEKTA.cancel).toHaveBeenCalledOnce();
  });
});

describe("repairImport", () => {
  it("applies the whole plan and gives a copy under another name", async () => {
    const { all, LEKTA } = steps();
    const file = docx();
    const out = await repairImport(file, plan, signal(), all);
    expect(out).toMatchObject({ kind: "repaired", changed: ["Margine"], skipped: 0, before: 60, after: 60 });
    expect(LEKTA.apply).toHaveBeenCalledWith(file, [item]);
    const copy = out?.kind === "repaired" ? out.file : null;
    expect(copy?.name).not.toBe("rad.docx");
    expect(copy?.name.endsWith(".docx")).toBe(true);
    expect(new Uint8Array(await copy!.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
  });
  it("gives no copy when nothing changed, the package is not sound or the switch went off", async () => {
    const same = steps({ apply: async () => ({ ...changed, changelog: [] }) });
    expect(await repairImport(docx(), plan, signal(), same.all)).toEqual({ kind: "nothing" });
    const unsound = steps({ apply: async () => ({ ...changed, integrityFailure: { part: "word/document.xml", problem: "kvar" } }) });
    expect(await repairImport(docx(), plan, signal(), unsound.all)).toEqual({ kind: "integrity" });
    const off = steps({}, { enabled: async () => "off" });
    expect(await repairImport(docx(), plan, signal(), off.all)).toEqual({ kind: "off" });
    expect(off.LEKTA.apply).not.toHaveBeenCalled();
    const stop = new AbortController();
    stop.abort();
    expect(await repairImport(docx(), plan, stop.signal, steps().all)).toBeNull();
  });
});
