import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PAGES, resolve } from "../../../../routes";

describe("NF-A-UVOZ-NASTAVNIKA-WEB: the route is mounted and only the administrator reaches it", () => {
  it("has a Next page and a registered page for the administrator", () => {
    expect(existsSync(join(__dirname, "../../../../../app/(host)/ustanova/uvoz-nastavnika/page.tsx"))).toBe(true);
    expect(PAGES.find((p) => p.path === "/ustanova/uvoz-nastavnika")).toMatchObject({ label: "Uvoz nastavnika", roles: ["admin"], current: "/ustanova/pregled" });
  });
  it("sends a teacher, a student and a signed-out visitor elsewhere", () => {
    expect(resolve("/ustanova/uvoz-nastavnika", "admin")).toMatchObject({ kind: "page" });
    expect(resolve("/ustanova/uvoz-nastavnika", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/ustanova/uvoz-nastavnika", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/ustanova/uvoz-nastavnika", null)).toEqual({ kind: "redirect", to: "/" });
  });
});
