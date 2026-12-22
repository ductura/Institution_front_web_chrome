import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES, resolve } from "../../../routes";
import { chosenIds, isAcademicYear, openingsOfYear, suggestedYear, transferable, yearChoices, type PreviewCourse } from "./model";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const course = (n: number, action: PreviewCourse["outcome"]): PreviewCourse => ({
  sourceCourseId: id(n), name: `Ogledni kolegij ${n}`, aiPolicy: "prohibited", holderId: null, groups: [], outcome: action, courseId: null,
});

describe("model nove akademske godine", () => {
  it("godina je valjana samo kad je druga godina prva plus jedan", () => {
    expect(isAcademicYear("2026/2027")).toBe(true);
    expect(isAcademicYear("2026/2028")).toBe(false);
    expect(isAcademicYear("2026-2027")).toBe(false);
    expect(isAcademicYear("")).toBe(false);
  });

  it("predlaže godinu nakon najnovije poznate; bez poznatih ne predlaže ništa", () => {
    expect(suggestedYear(["2024/2025", "2026/2027", "2025/2026"])).toBe("2027/2028");
    expect(suggestedYear(["neispravno"])).toBeNull();
    expect(suggestedYear([])).toBeNull();
  });

  it("izbor godina: predložena i poznate, najnovija prva, svaka jednom", () => {
    expect(yearChoices(["2025/2026", "2026/2027"])).toEqual(["2027/2028", "2026/2027", "2025/2026"]);
    expect(yearChoices([])).toEqual([]);
  });

  it("prenosiv je samo kolegij koji bi poslužitelj stvorio", () => {
    const all = [course(1, "create"), course(2, "exists"), course(3, "same_name"), course(4, "no_holder"), course(5, "create")];
    expect(transferable(all).map((c) => c.sourceCourseId)).toEqual([id(1), id(5)]);
  });

  it("šalju se samo odabrani prenosivi kolegiji; odabir neprenosivog se odbacuje", () => {
    const all = [course(1, "create"), course(2, "exists"), course(3, "create")];
    expect(chosenIds(all, new Set([id(3), id(2)]))).toEqual([id(3)]);
    expect(chosenIds(all, new Set())).toEqual([]);
  });

  it("otvoreni kolegiji godine: samo ta godina, prvo oni koji čekaju odluku", () => {
    const o = (name: string, state: string, academicYear = "2027/2028") => ({ name, state, academicYear });
    expect(openingsOfYear([o("B", "kept"), o("A", "pending"), o("Z", "pending", "2026/2027")], "2027/2028").map((x) => x.name)).toEqual(["A", "B"]);
  });

  it("ruta: vidi je samo administrator; ostali odlaze na svoj početak", () => {
    const path = "/ustanova/nova-godina";
    expect(PAGES.some((p) => p.path === path)).toBe(true);
    expect(resolve(path, "admin").kind).toBe("page");
    expect(resolve(path, "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve(path, "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve(path, null)).toEqual({ kind: "redirect", to: "/" });
  });

  it("stranica je montirana u app/(host)", () => {
    const page = readFileSync(join(import.meta.dirname, "../../../../app/(host)/ustanova/nova-godina/page.tsx"), "utf8");
    expect(page).toContain("institution/new-year/routes");
  });
});
