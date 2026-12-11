import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// FUN-NAV-KOLEGIJI-KODOVI: the page reaches the server only through createApi and the N-01 readers, never a network primitive of its own.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b/;
const DIR = import.meta.dirname;

describe("no direct API in Kolegiji i kodovi za upis", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files).toContain("CourseCodesPage.tsx");
    for (const f of files) expect({ f, hit: FORBIDDEN.test(readFileSync(join(DIR, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("asks only routes the course card of N-01 already asks, and issues or revokes nothing", () => {
    const root = readFileSync(join(DIR, "CourseCodesRoot.tsx"), "utf8");
    expect([...root.matchAll(/"([a-z]+(?:\.[a-z-]+)+)"/g)].map((m) => m[1])).toEqual(["institution.enrollment-code-state.get"]);
    expect(root).toContain("readTeacherCourses");
    expect(readFileSync(join(DIR, "CourseCodesPage.tsx"), "utf8")).not.toMatch(/enrollment-code(-revocation)?\.post/);
  });
  it("the route page mounts the page, and keeps forwarding a link that still carries a query", () => {
    const route = readFileSync(join(DIR, "../../../../app/(host)/nastavnik/kolegiji-i-kodovi/page.tsx"), "utf8");
    expect(route).toContain("CourseCodesRoot");
    expect(route).toContain("redirect(`/nastavnik/moji-kolegiji?${rest}`)");
  });
});
