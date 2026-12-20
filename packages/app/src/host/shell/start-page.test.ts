import { describe, expect, it } from "vitest";

import { effectiveStartPage, isStartPage, startPagesFor, startRedirect, startRoute } from "./start-page";

describe("start page by role", () => {
  it("offers each role only pages it may open", () => {
    expect(startPagesFor("student")).toEqual(["pocetna", "radovi", "kalendar"]);
    expect(startPagesFor("teacher")).toEqual(["pocetna", "radovi", "kalendar"]);
    expect(startPagesFor("admin")).toEqual(["pocetna"]);
    expect(startPagesFor(null)).toEqual([]);
  });

  it("leads each role to its own page, with the faculty prefix", () => {
    expect(startRoute("radovi", "student", "demo-fakultet")).toBe("/fakultet/demo-fakultet/student/moji-radovi");
    expect(startRoute("kalendar", "teacher", "demo-fakultet")).toBe("/fakultet/demo-fakultet/nastavnik/kalendar");
    expect(startRoute("radovi", "teacher", null)).toBe("/nastavnik/radovi-uz-mentora");
  });

  it("falls back to the home for a page the role cannot open or a value nobody knows", () => {
    expect(startRoute("radovi", "admin", null)).toBe("/ustanova/pregled");
    expect(startRoute("poruke", "student", null)).toBe("/student/moji-zadaci");
    expect(startRoute("nepoznato", "student", null)).toBe("/student/moji-zadaci");
    expect(startRoute(42, "teacher", null)).toBe("/nastavnik/moji-kolegiji");
    expect(effectiveStartPage("obavijesti", "student")).toBe("pocetna");
    expect(isStartPage("kalendar")).toBe(true);
    expect(isStartPage("kalendar ")).toBe(false);
  });
});

describe("redirect after sign-in", () => {
  const base = { institutionSlug: null, value: "radovi" as unknown };
  it("leads a person who came to the plain entry", () => {
    expect(startRedirect({ ...base, route: "/", role: "student" })).toBe("/student/moji-radovi");
    expect(startRedirect({ ...base, route: "/", role: "teacher" })).toBe("/nastavnik/radovi-uz-mentora");
  });

  it("never replaces a direct link: the notification's address has priority", () => {
    expect(startRedirect({ ...base, route: "/student/zadatak/abc", role: "student" })).toBeNull();
    expect(startRedirect({ ...base, route: "/student/moji-zadaci", role: "student" })).toBeNull();
    expect(startRedirect({ ...base, route: "/nastavnik/rad/xyz/pregled", role: "teacher" })).toBeNull();
  });

  it("stays when the choice is the home, the role is unknown, or the role cannot open the page", () => {
    expect(startRedirect({ ...base, route: "/", role: "student", value: "pocetna" })).toBeNull();
    expect(startRedirect({ ...base, route: "/", role: null })).toBeNull();
    expect(startRedirect({ ...base, route: "/", role: "admin" })).toBeNull();
  });
});
