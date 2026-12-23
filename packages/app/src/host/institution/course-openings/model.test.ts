import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES, resolve } from "../../../routes";
import { groupByYear, mergeTargets, pendingCount, suggestedTarget, type Opening } from "./model";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const opening = (n: number, over: Partial<Opening> = {}): Opening => ({
  courseId: id(n), name: `Ogledni kolegij ${n}`, academicYear: "2026/2027", aiPolicy: "prohibited",
  openedAt: `2026-10-0${n}T10:00:00.000Z`, state: "pending", resolvedAt: null, mergedInto: null, similarCourseId: null, ...over,
});

describe("model otvorenih kolegija", () => {
  it("grupira po akademskoj godini, najnovija prva, a unutar godine prvo kolegiji koji čekaju odluku", () => {
    const groups = groupByYear([
      opening(1, { academicYear: "2025/2026" }),
      opening(2, { state: "kept" }),
      opening(3),
      opening(4, { academicYear: "2027/2028" }),
    ]);
    expect(groups.map((g) => g.year)).toEqual(["2027/2028", "2026/2027", "2025/2026"]);
    expect(groups[1]!.openings.map((o) => o.courseId)).toEqual([id(3), id(2)]);
  });
  it("prazan popis nema godina", () => {
    expect(groupByYear([])).toEqual([]);
    expect(pendingCount([])).toBe(0);
  });
  it("broji kolegije koji čekaju odluku", () => {
    expect(pendingCount([opening(1), opening(2, { state: "merged" }), opening(3)])).toBe(2);
  });
  it("kolegij se ne nudi sam sebi za spajanje", () => {
    const courses = [1, 2, 3].map((n) => ({ courseId: id(n), name: `K${n}` }));
    expect(mergeTargets(id(2), courses).map((c) => c.courseId)).toEqual([id(1), id(3)]);
  });
  it("predlaže sličan kolegij samo ako je među izborima", () => {
    const targets = [{ courseId: id(1), name: "K1" }];
    expect(suggestedTarget(opening(2, { similarCourseId: id(1) }), targets)).toBe(id(1));
    expect(suggestedTarget(opening(2, { similarCourseId: id(9) }), targets)).toBe("");
    expect(suggestedTarget(opening(2), targets)).toBe("");
  });
});

describe("ruta /ustanova/otvaranja-kolegija", () => {
  const path = "/ustanova/otvoreni-kolegiji";
  it("vidi je samo administrator; ostali odlaze na svoj početak", () => {
    expect(PAGES.some((p) => p.path === path)).toBe(true);
    expect(resolve(path, "admin").kind).toBe("page");
    expect(resolve(path, "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve(path, "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve(path, null)).toEqual({ kind: "redirect", to: "/" });
  });
  it("stranica je montirana u app/(host)", () => {
    const page = readFileSync(join(import.meta.dirname, "../../../../app/(host)/ustanova/otvoreni-kolegiji/page.tsx"), "utf8");
    expect(page).toContain("institution/course-openings/routes");
  });
});
