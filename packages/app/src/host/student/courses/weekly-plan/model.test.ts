import { describe, expect, it } from "vitest";

import { materialFilePath, materialFrom, materialHref, sizeLabel, sortedWeeks, weekFrom, weekLabel, type Week } from "./model";

// Every id, name and date below is invented.
const C = "00000000-0000-4000-8000-0000000000c1";
const M = "00000000-0000-4000-8000-0000000000d1";
const draft = { weekNumber: "3", title: "", startsOn: "", note: "", assignmentIds: [] as string[] };

describe("weekFrom", () => {
  it("turns blank fields into null and keeps the number apart", () => {
    expect(weekFrom(draft)).toEqual({ ok: true, weekNumber: 3, body: { title: null, startsOn: null, note: null, assignmentIds: [] } });
  });
  it("refuses a bad number, a taken number, a bad date, a long title or note and too many tasks", () => {
    for (const n of ["", "0", "61", "1.5", "-2", "03", "x"]) expect(weekFrom({ ...draft, weekNumber: n })).toEqual({ ok: false, problem: "weekNumber" });
    expect(weekFrom(draft, [3])).toEqual({ ok: false, problem: "weekTaken" });
    expect(weekFrom({ ...draft, startsOn: "2026-02-30" })).toEqual({ ok: false, problem: "date" });
    expect(weekFrom({ ...draft, title: "x".repeat(201) })).toEqual({ ok: false, problem: "titleLong" });
    expect(weekFrom({ ...draft, note: "x".repeat(2001) })).toEqual({ ok: false, problem: "noteLong" });
    expect(weekFrom({ ...draft, assignmentIds: Array.from({ length: 21 }, (_, i) => `a${i}`) })).toEqual({ ok: false, problem: "tooManyAssignments" });
  });
  it("keeps a multi-line note and drops a repeated task", () => {
    const r = weekFrom({ ...draft, note: "a\nb", assignmentIds: ["x", "x"] });
    expect(r).toMatchObject({ ok: true, body: { note: "a\nb", assignmentIds: ["x"] } });
  });
});

describe("materialFrom", () => {
  const file = (name: string, size = 10, type = "") => ({ name, size, type });
  const base = { kind: "literature" as const, title: "Skripta", url: "", file: null };
  it("takes a file or a link, never both or neither", () => {
    expect(materialFrom({ ...base, file: file("a.pdf") }, 0)).toMatchObject({ ok: true });
    expect(materialFrom({ ...base, url: "https://primjer.hr/a" }, 0)).toMatchObject({ ok: true, url: "https://primjer.hr/a" });
    expect(materialFrom(base, 0)).toEqual({ ok: false, problem: "materialSource" });
    expect(materialFrom({ ...base, url: "https://primjer.hr/a", file: file("a.pdf") }, 0)).toEqual({ ok: false, problem: "materialSource" });
  });
  it("refuses a link that is not https, a wrong type, a size outside 1 byte..10 MB, no title and a full week", () => {
    expect(materialFrom({ ...base, url: "http://primjer.hr" }, 0)).toEqual({ ok: false, problem: "materialUrl" });
    expect(materialFrom({ ...base, url: "javascript:alert(1)" }, 0)).toEqual({ ok: false, problem: "materialUrl" });
    expect(materialFrom({ ...base, file: file("a.exe") }, 0)).toEqual({ ok: false, problem: "materialType" });
    expect(materialFrom({ ...base, file: file("a.pdf", 10, "text/html") }, 0)).toEqual({ ok: false, problem: "materialType" });
    expect(materialFrom({ ...base, file: file("a.pdf", 0) }, 0)).toEqual({ ok: false, problem: "materialSize" });
    expect(materialFrom({ ...base, file: file("a.pdf", 10 * 1024 * 1024 + 1) }, 0)).toEqual({ ok: false, problem: "materialSize" });
    expect(materialFrom({ ...base, title: "  ", file: file("a.pdf") }, 0)).toEqual({ ok: false, problem: "materialTitle" });
    expect(materialFrom({ ...base, file: file("a.pdf") }, 30)).toEqual({ ok: false, problem: "materialLimit" });
  });
});

describe("links and labels", () => {
  it("builds the file address from the contract's path, with the ids encoded", () => {
    expect(materialFilePath(C, M)).toBe(`/api/v1/courses/${C}/weekly-plan/materials/${M}`);
    expect(materialFilePath("a/b", M)).toContain("a%2Fb");
    expect(materialFilePath(" ", M)).toBeNull();
  });
  it("opens a link as it is only when it is https, else the stored file, else nothing", () => {
    expect(materialHref(C, { materialId: M, url: "https://primjer.hr/a", mediaType: null })).toBe("https://primjer.hr/a");
    expect(materialHref(C, { materialId: M, url: "javascript:alert(1)", mediaType: null })).toBeNull();
    expect(materialHref(C, { materialId: M, url: null, mediaType: "application/pdf" })).toBe(materialFilePath(C, M));
    expect(materialHref(C, { materialId: M, url: null, mediaType: null })).toBeNull();
  });
  it("says sizes and weeks in Croatian and sorts weeks by number", () => {
    expect(sizeLabel(null)).toBeNull();
    expect(sizeLabel(2048)).toBe("2 KB");
    expect(sizeLabel(1.5 * 1024 * 1024)).toBe("1,5 MB");
    expect(weekLabel({ weekNumber: 2, title: null })).toBe("2. tjedan");
    expect(weekLabel({ weekNumber: 2, title: "Uvod" })).toBe("2. tjedan: Uvod");
    const w = (n: number) => ({ weekNumber: n }) as Week;
    expect(sortedWeeks([w(3), w(1), w(2)]).map((x) => x.weekNumber)).toEqual([1, 2, 3]);
  });
});
