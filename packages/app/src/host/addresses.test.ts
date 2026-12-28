// NAZ-ULOGE-ADRESE: every old address leads permanently to its new one, every new address is a page of exactly its
// own role, and no role reaches another's page by an old address or a new one.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import type { SessionRole } from "../../../../src/client/api.ts";
import { homeHref, navFor, type ShellRole } from "../../../../src/components/shell/nav.ts";
import { BASE } from "../bases";
import { internalRoute, NO_ACCESS, PAGES, parentOf, pathMatches, resolve, signedInHome } from "../routes";
import { courseCopyPath, newAssignmentPath } from "./teacher/course-copy/model";
import { courseRulesPath } from "./teacher/course-rules/model";
import { aggregatePath } from "./teacher/course-aggregate/model";
import { groupPath } from "./teacher/group-overview/model";
import { rosterPath } from "./teacher/n04/model";
import { coursePagePath, courseOverviewPath, taskPaths } from "./teacher/assignment-card/model";
import { extensionPath } from "./teacher/n06/model";
import { courseHref, noticeHref } from "./student/enrol/course-read";
import { editorPath } from "./student/enrol/model";
import { receiptPath } from "./student/submission/receipt/model";
import { declarationPath, noticePath, workPath } from "./editor/assistant-rules/assistant-rules";
import {
  ADDRESS_MOVES, ADMIN_HOME, addressRedirects, isOldAddress, movedAddress, SHARED_MOVES, sharedMovedAddress, STUDENT_HOME,
  TEACHER_HOME,
} from "./addresses";

const ROLES: readonly ShellRole[] = ["student", "teacher", "admin"];
/** A concrete address of a pattern: each bracketed segment becomes an invented id. */
const concrete = (pattern: string) => pattern.replace(/\[(\w+)\]/g, (_, name: string) => `izm-${name.toLowerCase()}`);
const SLUG = "izm-fakultet";
/** The role whose page an address is, by its space. */
function ownerOf(path: string): ShellRole {
  if (path.startsWith("/student") || path.startsWith(`/fakultet/[institution]/student`)) return "student";
  if (path.startsWith("/nastavnik") || path.startsWith(`/fakultet/[institution]/nastavnik`)) return "teacher";
  return "admin";
}
const facultyOf = (path: string) => path.replace("[institution]", SLUG);

describe("old addresses (NAZ-ULOGE-ADRESE)", () => {
  it.each(ADDRESS_MOVES.map((m) => [m.from, m.to] as const))("%s leads permanently to %s", async (from, to) => {
    // The load: next.config.ts answers the old address under the basePath with a permanent redirect (308).
    const named = (pattern: string) => pattern.replace(/\[(\w+)\]/g, ":$1");
    expect(await nextConfig.redirects?.()).toContainEqual({ source: named(from), destination: named(to), permanent: true });
    // The host: the same address in the app is forwarded to the same new one, the concrete ids carried over.
    const owner = ownerOf(to);
    const old = concrete(facultyOf(from));
    const next = concrete(facultyOf(to));
    expect(movedAddress(old)).toBe(next);
    expect(resolve(old, owner, [], from.startsWith("/fakultet") ? SLUG : null)).toEqual({ kind: "redirect", to: next });
    // The new address opens the page for its own role, with the query kept by the link as it was.
    const opened = resolve(next, owner, [], next.startsWith("/fakultet") ? SLUG : null);
    expect(opened.kind).toBe("page");
    expect(internalRoute(`${old}?a=1#b`, BASE)).toBe(`${next}?a=1#b`);
    expect(internalRoute(`${BASE}${old}?a=1`, BASE)).toBe(`${next}?a=1`);
  });

  it("are no longer pages, and each one leads to a page", () => {
    for (const move of ADDRESS_MOVES) {
      if (move.from.startsWith("/fakultet")) continue;
      expect(PAGES.some((p) => pathMatches(p.path, concrete(move.from))), move.from).toBe(false);
      expect(PAGES.some((p) => pathMatches(p.path, concrete(move.to))), move.to).toBe(true);
    }
    for (const move of SHARED_MOVES) {
      expect(PAGES.some((p) => pathMatches(p.path, concrete(move.from))), move.from).toBe(false);
      for (const to of Object.values(move.to)) expect(PAGES.some((p) => pathMatches(p.path, concrete(to))), to).toBe(true);
    }
  });

  it("are all in next.config.ts, permanent, and none of them names a public page", async () => {
    const redirects = await nextConfig.redirects?.();
    for (const redirect of addressRedirects()) {
      expect(redirects).toContainEqual(redirect);
      expect(redirect.permanent).toBe(true);
    }
    expect(addressRedirects()).toHaveLength(ADDRESS_MOVES.length);
    for (const page of PAGES.filter((p) => p.public === true)) expect(isOldAddress(concrete(page.path)), page.path).toBe(false);
  });

  it("of another role's page give no access: the asking role is led to its own home, as on the new address", () => {
    for (const move of ADDRESS_MOVES) {
      if (move.from.startsWith("/fakultet") || move.from === "/student" || move.from === "/nastavnik" || move.from === "/ustanova") continue;
      const owner = ownerOf(move.to);
      const next = concrete(move.to);
      for (const role of ROLES.filter((r) => r !== owner)) {
        // IDN-17: staff without the student role may open the joining page, which is how they get the role.
        if (move.to === "/student/upis-u-kolegij") expect(resolve(next, role), `${move.to} for ${role}`).toMatchObject({ kind: "page", page: { path: move.to } });
        else expect(resolve(next, role), `${move.to} for ${role}`).toEqual({ kind: "redirect", to: homeHref(role) });
      }
      expect(resolve(next, null), `${move.to} without a role`).toEqual({ kind: "redirect", to: "/" });
    }
  });

  it("two roles opened lead each role to its own page, and nobody else anywhere but home", () => {
    expect(sharedMovedAddress("/zadatak/a1", "student")).toBe("/student/zadatak/a1");
    expect(sharedMovedAddress("/zadatak/a1", "teacher")).toBe("/nastavnik/zadatak/a1");
    expect(sharedMovedAddress("/analiza", "student")).toBe("/student/statisticka-analiza");
    expect(sharedMovedAddress("/analiza", "teacher")).toBe("/nastavnik/statisticka-analiza");
    expect(resolve("/zadatak/a1", "student")).toEqual({ kind: "redirect", to: "/student/zadatak/a1" });
    expect(resolve("/zadatak/a1", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/zadatak/a1" });
    expect(resolve("/analiza", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/statisticka-analiza" });
    expect(resolve("/zadatak/a1", "admin")).toEqual({ kind: "redirect", to: ADMIN_HOME });
    expect(resolve("/analiza", "admin")).toEqual({ kind: "redirect", to: ADMIN_HOME });
    expect(resolve("/zadatak/a1", null)).toEqual({ kind: "redirect", to: "/" });
    expect(resolve("/zadatak/a1", null, ["network_engineer"])).toEqual({ kind: "redirect", to: "/operater/stanje-sustava" });
    // A role-dependent answer must never be cached: no permanent redirect for these.
    for (const move of SHARED_MOVES) expect(addressRedirects().some((r) => r.source === move.from.replace(/\[(\w+)\]/g, ":$1"))).toBe(false);
    // The two notices stay each role's own: the student's refuses the teacher and the other way round.
    expect(resolve("/student/zadatak/a1", "teacher")).toEqual({ kind: "redirect", to: TEACHER_HOME });
    expect(resolve("/nastavnik/zadatak/a1", "student")).toEqual({ kind: "redirect", to: STUDENT_HOME });
    expect(resolve("/nastavnik/zadatak/novi", "teacher")).toMatchObject({ kind: "page", page: { path: "/nastavnik/zadatak/novi" } });
    expect(resolve("/nastavnik/zadatak/a1", "teacher")).toMatchObject({ kind: "page", page: { path: "/nastavnik/zadatak/[assignmentId]" } });
    // The teacher's notice does not become the way back of the assignment's own pages (merlin, uredi, predaje …).
    expect(parentOf("/nastavnik/zadatak/a1/merlin", "teacher")?.path).toBe(TEACHER_HOME);
  });

  it("match only the whole address: an unknown old path stays not found, and a malformed one is no move", () => {
    expect(movedAddress("/zadaci/nepostojece")).toBeNull();
    expect(resolve("/zadaci/nepostojece", "student")).toEqual({ kind: "notFound" });
    expect(movedAddress("/rad//predaja")).toBeNull();
    expect(movedAddress("/nastavnik/brz-put")).toBeNull();
    expect(movedAddress("/hasOwnProperty")).toBeNull();
    expect(sharedMovedAddress("/zadatak/", "student")).toBeNull();
  });
});

describe("new addresses (NAZ-ULOGE-ADRESE)", () => {
  it("name the role: every role's page lives in its own space, and opens for that role only", () => {
    const EVERYONE = new Set(["/ustanova/izvoz-podataka"]);
    for (const page of PAGES) {
      if (page.path.startsWith("/student/")) expect(page.roles, page.path).toEqual(["student"]);
      else if (page.path.startsWith("/nastavnik/")) expect(page.roles, page.path).toEqual(["teacher"]);
      else if (page.path.startsWith("/ustanova/") && !EVERYONE.has(page.path)) expect(page.roles, page.path).toEqual(["admin"]);
      else if (page.roles.length > 0) throw new Error(`a role's page outside its space: ${page.path}`);
    }
  });

  it("lead every role's navigation to pages of that role, homes first", () => {
    expect(homeHref("student")).toBe(STUDENT_HOME);
    expect(homeHref("teacher")).toBe(TEACHER_HOME);
    expect(homeHref("admin")).toBe(ADMIN_HOME);
    for (const role of ROLES) {
      expect(navFor(role)[0]?.href).toBe(homeHref(role));
      for (const item of navFor(role)) expect(isOldAddress(item.href.split("?")[0] ?? ""), item.href).toBe(false);
    }
  });

  it("give the faculty's home the role's own address, and forward the old one", () => {
    expect(signedInHome("student", SLUG)).toBe(`/fakultet/${SLUG}${STUDENT_HOME}`);
    expect(signedInHome("teacher", SLUG)).toBe(`/fakultet/${SLUG}${TEACHER_HOME}`);
    expect(resolve(`/fakultet/${SLUG}/student/moji-zadaci`, "student", [], SLUG).kind).toBe("page");
    expect(resolve(`/fakultet/${SLUG}/nastavnik/moji-kolegiji`, "student", [], SLUG)).toEqual({ kind: "redirect", to: `/fakultet/${SLUG}${STUDENT_HOME}` });
    expect(resolve(`/fakultet/${SLUG}/zadaci`, "student", [], SLUG)).toEqual({ kind: "redirect", to: `/fakultet/${SLUG}${STUDENT_HOME}` });
  });

  it("leave the operator's pages to its account kinds", () => {
    const accounts: readonly SessionRole[] = ["student"];
    expect(resolve("/operater/stanje-sustava", "student", accounts)).toEqual({ kind: "redirect", to: NO_ACCESS });
  });
});

describe("links of the app (NAZ-ULOGE-ADRESE)", () => {
  // The screens build some addresses by joining pieces; each built address must be a page of its own role.
  it("built by the screens' path builders open as pages for their role", () => {
    const opens = (href: string, role: ShellRole) => {
      const path = href.split(/[?#]/, 1)[0] ?? "";
      expect(resolve(path, role), `${href} for ${role}`).toMatchObject({ kind: "page" });
    };
    for (const href of [courseCopyPath("k1"), newAssignmentPath("a1"), courseRulesPath("k1"), aggregatePath("k1"), groupPath("k1", "G1"),
      rosterPath("k1"), coursePagePath("k1"), courseOverviewPath("k1"), extensionPath("a1"), ...Object.values(taskPaths("a1"))]) opens(href, "teacher");
    for (const href of [courseHref("k1"), noticeHref("a1"), editorPath("a1"), receiptPath("a1"), declarationPath("a1"), noticePath("a1"), workPath("a1")]) opens(href, "student");
  });


  // The screens, the shell and the host write their links as quoted paths; none may be an old address any more.
  const root = join(import.meta.dirname, "../../../..");
  const DIRS = ["packages/app/src", "packages/app/app", "packages/ui/src", "src/components", "src/lib", "src/client"];
  // problem-report.ts holds the server's unchanged list of page templates (the wire), translated from the new addresses.
  const SKIP = /\.test\.|addresses\.ts$|support\/problem-report\.ts$/;
  function* files(dir: string): Generator<string> {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) yield* files(path);
      else if (/\.(ts|tsx)$/.test(name) && !SKIP.test(path)) yield path;
    }
  }

  it("never point at an old address", () => {
    const found: string[] = [];
    for (const dir of DIRS) {
      for (const file of files(join(root, dir))) {
        const text = readFileSync(file, "utf8");
        for (const match of text.matchAll(/["'`](\/(?:zadaci|rad|zadatak|upis|nastavnik|ustanova|analiza)(?:\/[\w\-[\]]+)*)(?=["'`?#])/g)) {
          const path = match[1] ?? "";
          if (isOldAddress(path)) found.push(`${relative(root, file)}: ${path}`);
        }
      }
    }
    expect(found).toEqual([]);
  });
});
