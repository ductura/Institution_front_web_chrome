import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { selfCheckHr as t } from "./messages.hr";
import { EMPTY, parseSelfCheck, partOf, readSelfCheck, selfCheckKey, serializeSelfCheck, setMark, summary, WHOLE, writeSelfCheck } from "./self-check";

const LEVELS = [{ label: "Slabo", descriptor: "" }];
const CRITERIA = [{ id: "a", title: "Teza", levels: LEVELS }, { id: "b", title: "Izvori", levels: LEVELS }, { id: "c", title: "Jezik", levels: LEVELS }];

describe("IDE-F3-WEB-RUBRIKA-SAMOPROVJERA model", () => {
  it("names the part by the chapter's title without its number, the text before the first chapter WHOLE", () => {
    expect(partOf({ title: "2. Metoda istraživanja" })).toBe("Metoda istraživanja");
    expect(partOf(null)).toBe(WHOLE);
  });

  it("sets, changes and takes away a mark without changing its input", () => {
    const one = setMark(EMPTY, "Uvod", "a", "radim");
    expect(EMPTY.size).toBe(0);
    const two = setMark(one, "Uvod", "a", "ispunjeno");
    expect(one.get("Uvod")?.get("a")).toBe("radim");
    expect(two.get("Uvod")?.get("a")).toBe("ispunjeno");
    expect(setMark(two, "Uvod", "a", "ispunjeno").has("Uvod")).toBe(false);
    expect(setMark(two, "Uvod", "a", null).size).toBe(0);
  });

  it("sums up per criterion: met in some part wins, else in progress, else not marked; parts in order", () => {
    let check = setMark(EMPTY, "Uvod", "a", "radim");
    check = setMark(check, "Rasprava", "a", "ispunjeno");
    check = setMark(check, "Uvod", "b", "radim");
    check = setMark(check, "Uvod", "gone", "ispunjeno");
    expect(summary(CRITERIA, check).map((r) => [r.criterion.id, r.status, r.parts])).toEqual([
      ["a", "ispunjeno", ["Uvod", "Rasprava"]], ["b", "radim", ["Uvod"]], ["c", "neoznaceno", []],
    ]);
  });

  it("OC-36: a doubt counts as marked, but gives way to work in progress and to met, in any order", () => {
    const status = (...marks: ("ispunjeno" | "radim" | "nesigurno")[]) =>
      summary(CRITERIA, marks.reduce((check, mark, i) => setMark(check, `Dio ${i}`, "a", mark), EMPTY))[0]!.status;
    expect(status("nesigurno")).toBe("nesigurno");
    expect([status("nesigurno", "radim"), status("radim", "nesigurno")]).toEqual(["radim", "radim"]);
    expect([status("nesigurno", "ispunjeno"), status("ispunjeno", "nesigurno")]).toEqual(["ispunjeno", "ispunjeno"]);
    const check = setMark(EMPTY, "Uvod", "a", "nesigurno");
    expect(parseSelfCheck(serializeSelfCheck(check))).toEqual(check);
  });

  it("stores and reads back the note, and drops anything of another shape", () => {
    const check = setMark(setMark(EMPTY, WHOLE, "a", "radim"), "Uvod", "b", "ispunjeno");
    expect(parseSelfCheck(serializeSelfCheck(check))).toEqual(check);
    expect(parseSelfCheck("nije json").size).toBe(0);
    expect(parseSelfCheck("[1]").size).toBe(0);
    const mixed = parseSelfCheck(JSON.stringify({ Uvod: { a: "ispunjeno", b: "ocjena 5", c: 3 }, Kraj: "x", Prazno: {} }));
    expect([...mixed.keys()]).toEqual(["Uvod"]);
    expect([...mixed.get("Uvod")!.entries()]).toEqual([["a", "ispunjeno"]]);
  });

  it("keeps the note per scope, work and rubric version, and survives a storage that refuses", () => {
    expect(selfCheckKey("s", "AB", 2)).toBe("ductura.rubric-self.v1:s:ab:2");
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    const check = setMark(EMPTY, "Uvod", "a", "radim");
    expect(writeSelfCheck(store, "k", check)).toBe(true);
    expect(readSelfCheck(store, "k")).toEqual(check);
    expect(writeSelfCheck(store, "k", EMPTY)).toBe(true);
    expect(data.has("k")).toBe(false);
    const full = { setItem: () => { throw new Error("quota"); }, removeItem: () => undefined };
    expect(writeSelfCheck(full, "k", check)).toBe(false);
    expect(writeSelfCheck(null, "k", check)).toBe(false);
    expect(readSelfCheck({ getItem: () => { throw new Error("denied"); } }, "k").size).toBe(0);
  });

  it("is a personal note: the texts say so and name no grade, points, number or sum", () => {
    expect(t.note).toMatch(/nastavniku/);
    const all = JSON.stringify([t.heading, t.note, t.marks, t.status, t.overview, t.wholeWork, t.notSaved]);
    expect(all).not.toMatch(/bod|ocjen[aeu] [0-9]|%|zbroj|[0-9]/i);
  });

  it("sends nothing: the model and the card make no call but the rubric's read", () => {
    const model = readFileSync(join(import.meta.dirname, "self-check.ts"), "utf8");
    const card = readFileSync(join(import.meta.dirname, "SelfCheck.tsx"), "utf8");
    expect(model).not.toMatch(/createApi|fetch\(/);
    expect(card.match(/readRubric\(/g)).toHaveLength(1);
    expect(card).not.toMatch(/fetch\(|\.post"|\.put"/);
  });

  it("is mounted once, under the criteria in Upute, so every panel layout and a phone reach it", () => {
    const page = readFileSync(join(import.meta.dirname, "../WorkEditorPage.tsx"), "utf8");
    expect(page.match(/<RubricSelfCheck editor=\{editor\} scope=\{scope\} assignmentId=\{assignmentId\} \/>/g)).toHaveLength(1);
    expect(page).toMatch(/<RubricCard [^\n]*\n[^\n]*OC-36[^\n]*\n\s*<RubricSelfCheck /);
  });
});
