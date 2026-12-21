import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";
import { tabTitle } from "../host/document-title";
import { ALARMS, EDITOR_REPAIR, PAGES, SYSTEM_HEALTH } from "../routes";
import { cataloguesFor } from "./catalogue";
import { actorsOf, PAGE_ACTORS, pageNameTable, ROLE_NAMES } from "./page-names";

const hr = cataloguesFor("hr");
const en = cataloguesFor("en");

describe("NAZ-ULOGE-NASLOVI: the name of every page for every role", () => {
  it("gives every page a name for each role that opens it, in both languages", () => {
    for (const lang of [hr, en]) {
      const table = pageNameTable(lang);
      for (const page of PAGES) {
        for (const actor of actorsOf(page)) {
          const row = table.find((r) => r.path === page.path && r.actor === actor);
          expect(row?.name.trim(), `${page.path} for ${actor}`).toBeTruthy();
        }
      }
    }
  });

  it("names a page of the /operater area for the administrator only when their account opens it (ARH-B2)", () => {
    const actors = (path: string) => actorsOf(PAGES.find((p) => p.path === path)!);
    expect(actors(ALARMS)).toEqual(["operator"]);
    expect(actors(EDITOR_REPAIR)).toEqual(["operator"]);
    expect([...actors(SYSTEM_HEALTH)].sort()).toEqual(["admin", "operator"]);
  });

  it("names no two pages alike for a role among the pages of the signed-in shell", () => {
    const signedIn = new Set(PAGES.filter((p) => p.public !== true).map((p) => p.path));
    for (const actor of PAGE_ACTORS) {
      const seen = new Map<string, string>();
      for (const row of pageNameTable(hr).filter((r) => r.actor === actor && signedIn.has(r.path))) {
        expect(seen.get(row.name), `${actor}: "${row.name}" for ${row.path} and ${seen.get(row.name)}`).toBeUndefined();
        seen.set(row.name, row.path);
      }
    }
  });

  it("titles the tab of every page, for every role, from its name", () => {
    for (const page of PAGES) {
      for (const actor of actorsOf(page).filter((a) => a !== "operator")) {
        const title = tabTitle(page, actor, false, null, hr);
        const name = pageNameTable(hr).find((r) => r.path === page.path && r.actor === actor)!.name;
        if (page.path === "/naslovnica") expect(title).toBe(hr.t.app.name);
        else expect(title, `${page.path} for ${actor}`).toBe(`${name}, ${hr.t.app.name}`);
      }
    }
  });

  it("names the pages of a role by that role's own words", () => {
    expect(pageNameTable(hr).find((r) => r.path === "/student/moji-kolegiji" && r.actor === "student")?.name).toBe("Moji kolegiji");
    expect(pageNameTable(hr).find((r) => r.path === "/student/moji-zadaci" && r.actor === "student")?.name).toBe("Moji zadaci");
    expect(pageNameTable(hr).find((r) => r.path === "/student/moji-kolegiji/[courseId]" && r.actor === "student")?.name).toBe("Moj kolegij");
    expect(pageNameTable(hr).find((r) => r.path === "/nastavnik/moji-kolegiji/[courseId]" && r.actor === "teacher")?.name).toBe("Kolegij");
  });

  it("keeps a role-specific name only for a route that exists", () => {
    for (const path of Object.keys(ROLE_NAMES)) expect(PAGES.some((p) => p.path === path), path).toBe(true);
  });

  it("uses no forbidden term in any name", () => {
    for (const row of pageNameTable(hr)) expect(findForbiddenTerms(row.name), row.name).toEqual([]);
  });
});
