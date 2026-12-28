import { CONSUMPTION } from "./host/operator/pilot-metrics/consumption/path";
import { describe, expect, it } from "vitest";

import { navFor } from "../../../src/components/shell/nav.ts";
import { INSTITUTIONS } from "./host/operator/institutions/path";
import type { AccountKind } from "../../../src/client/api.ts";
import { ALARMS, APP_SWITCH, EDITOR_REPAIR, INFRASTRUCTURE_PERMISSION, LEGAL_ADDENDUM_PROPOSALS, barFor, NETWORK_ENGINEER_START, placesFor, INFRASTRUCTURE, LIVE_SESSIONS, OPERATOR_GUIDE, OPERATOR_TOOLS, OPERATOR_SETTINGS, MOVED_FROM_OPERATOR, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH, SYSTEM_TOPOLOGY, OPERATOR_LOG, ACTION_LOG, INSTITUTION_BRANDING, baseOf, crumbsOf, parentOf, internalRoute, NO_ACCESS, OPERATOR_HOME, OPERATOR_INDEX, PROBLEM_REPORTS, PAGES, pathMatches, publicPage, resolve, routeOf, shellRole, browserRoute, hostRoute } from "./routes";

describe("baseOf and routeOf", () => {
  it("serves the app under /aplikacija only (D-318)", () => {
    expect(baseOf("/aplikacija/")).toBe("/aplikacija");
    expect(baseOf("/aplikacija/student/moji-zadaci")).toBe("/aplikacija");
    expect(baseOf("/aplikacija")).toBe("/aplikacija");
    expect(baseOf("/aplikacijax/zadaci")).toBe("/aplikacija");
  });

  it("reads the app's own path without the base or a trailing slash", () => {
    expect(routeOf("/aplikacija/", "/aplikacija")).toBe("/");
    expect(routeOf("/aplikacija", "/aplikacija")).toBe("/");
    expect(routeOf("/aplikacija/student/moji-kolegiji/", "/aplikacija")).toBe("/student/moji-kolegiji");
    expect(routeOf("/aplikacija/ustanova/pregled", "/aplikacija")).toBe("/ustanova/pregled");
  });
});

describe("browserRoute and hostRoute (edge addresses, D-318)", () => {
  it("reads the edge's addresses as the front's routes", () => {
    expect(browserRoute("/", "/aplikacija")).toBe("/naslovnica");
    expect(browserRoute("/pomoc", "/aplikacija")).toBe("/pomoc");
    expect(browserRoute("/stanje/", "/aplikacija")).toBe("/stanje");
    expect(browserRoute("/aplikacija", "/aplikacija")).toBe("/");
    expect(browserRoute("/aplikacija/", "/aplikacija")).toBe("/");
    expect(browserRoute("/aplikacija/student/moji-kolegiji", "/aplikacija")).toBe("/student/moji-kolegiji");
    expect(browserRoute("/aplikacijax", "/aplikacija")).toBe("/aplikacijax");
  });

  it("keeps the landing page public at the edge's root", () => {
    expect(publicPage(browserRoute("/", "/aplikacija"))?.path).toBe("/naslovnica");
  });

  it("uses Next's path under the base and the browser's address otherwise", () => {
    // Server render: the path the edge rewrote to; no browser address.
    expect(hostRoute("/naslovnica", null, "/aplikacija")).toBe("/naslovnica");
    // Hydration at "/": the address is outside the basePath, so it decides.
    expect(hostRoute("/", "/", "/aplikacija")).toBe("/naslovnica");
    expect(hostRoute("/pomoc", "/pomoc", "/aplikacija")).toBe("/pomoc");
    // A page under the base: Next's pathname, as before.
    expect(hostRoute("/student/moji-zadaci", "/aplikacija/student/moji-zadaci", "/aplikacija")).toBe("/student/moji-zadaci");
    expect(hostRoute("/", "/aplikacija", "/aplikacija")).toBe("/");
  });
});

describe("shellRole", () => {
  it("maps the institution's account kinds to the shell's spaces", () => {
    expect(shellRole("institution_admin")).toBe("admin");
    expect(shellRole("teacher")).toBe("teacher");
    expect(shellRole("student")).toBe("student");
    expect(shellRole("network_engineer")).toBeNull();
    expect(shellRole(null)).toBeNull();
  });
});

describe("resolve", () => {
  it("leads / to each role's own home", () => {
    expect(resolve("/", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/", "admin")).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
    expect(resolve("/", null)).toEqual({ kind: "noRole" });
  });

  it.each(["izmisljeni-fakultet", "drugo-uciliste"])("opens the right home from the %s session", (slug) => {
    expect(resolve("/", "student", [], slug)).toEqual({ kind: "redirect", to: `/fakultet/${slug}/student/moji-zadaci` });
    expect(resolve("/", "teacher", [], slug)).toEqual({ kind: "redirect", to: `/fakultet/${slug}/nastavnik/moji-kolegiji` });
    expect(resolve(`/fakultet/${slug}/student/moji-zadaci`, "student", [], slug)).toMatchObject({ kind: "page", page: { path: "/student/moji-zadaci" } });
    expect(resolve(`/fakultet/${slug}/nastavnik/moji-kolegiji`, "teacher", [], slug)).toMatchObject({ kind: "page", page: { path: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/", "admin", [], slug)).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
    expect(resolve("/student/moji-kolegiji", "student", [], slug)).toMatchObject({ kind: "page" });
  });

  it("uses the session when an address names a different institution or role", () => {
    const home = { kind: "redirect", to: "/fakultet/moje-uciliste/student/moji-zadaci" };
    expect(resolve("/fakultet/drugo-uciliste/student/moji-zadaci", "student", [], "moje-uciliste")).toEqual(home);
    expect(resolve("/fakultet/moje-uciliste/nastavnik/moji-kolegiji", "student", [], "moje-uciliste")).toEqual(home);
    expect(resolve("/fakultet/moje-uciliste/student/moji-zadaci", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/fakultet/moje-uciliste/student/moji-zadaci", null, [], "moje-uciliste")).toEqual({ kind: "noRole" });
  });

  it("opens every navigation item of a role for that role", () => {
    for (const page of PAGES) {
      for (const role of page.roles) expect(resolve(page.path, role)).toEqual({ kind: "page", page });
    }
    expect(resolve("/student/moji-zadaci", "student")).toMatchObject({ kind: "page", page: { kind: "studentHome" } });
    expect(resolve("/student/moji-kolegiji", "student")).toMatchObject({ kind: "page", page: { kind: "studentCourses" } });
    expect(resolve("/nastavnik/moji-kolegiji", "teacher")).toMatchObject({ kind: "page", page: { kind: "teacherCourses" } });
    expect(resolve("/nastavnik/radovi-uz-mentora", "teacher")).toMatchObject({ kind: "page", page: { kind: "mentoredWorks" } });
    expect(resolve("/nastavnik/brz-put", "teacher")).toMatchObject({ kind: "page", page: { kind: "pending" } });
  });

  it("IDN-17: opens the enrolment to a person without the student role, and no other student page", () => {
    for (const [role, account] of [["teacher", "teacher"], ["admin", "institution_admin"]] as const) {
      expect(resolve("/student/upis-u-kolegij", role, [account])).toMatchObject({ kind: "page" });
      expect(resolve("/student/moji-kolegiji", role, [account])).toMatchObject({ kind: "redirect" });
    }
    // With both roles the page stays the student's: a direct link switches the space, as for any student page.
    expect(resolve("/student/upis-u-kolegij", "teacher", ["teacher", "student"])).toMatchObject({ kind: "redirect" });
  });

  it("sends a page of another role back to the role's own home", () => {
    expect(resolve("/ustanova/pregled", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/student/moji-zadaci", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/nastavnik/moji-kolegiji", null)).toEqual({ kind: "redirect", to: "/" });
  });

  it("opens Kako Ductura radi for everyone and nothing else unknown", () => {
    expect(resolve("/kako-radi", null)).toMatchObject({ kind: "page" });
    expect(resolve("/kako-radi", "teacher")).toMatchObject({ kind: "page" });
    expect(resolve("/nema-ovoga", "student")).toEqual({ kind: "notFound" });
  });
});

describe("pathMatches", () => {
  it("matches a bracketed segment to any one non-empty segment", () => {
    expect(pathMatches("/student/zadatak/[id]", "/student/zadatak/izm-1")).toBe(true);
    expect(pathMatches("/student/radni-prostor/[assignmentId]/predaja", "/student/radni-prostor/a1/predaja")).toBe(true);
    expect(pathMatches("/student/zadatak/[id]", "/zadatak")).toBe(false);
    expect(pathMatches("/student/zadatak/[id]", "/student/zadatak/")).toBe(false);
    expect(pathMatches("/student/zadatak/[id]", "/zadatak/a/b")).toBe(false);
    expect(pathMatches("/student/radni-prostor/[assignmentId]/predaja", "/student/radni-prostor/a1/reprodukcija")).toBe(false);
    expect(pathMatches("/student/upis-u-kolegij", "/student/upis-u-kolegij")).toBe(true);
  });
});

describe("the student's pages of Ductus app/", () => {
  it("open for a student under any id, with their own label", () => {
    expect(resolve("/student/zadatak/izm-1", "student")).toMatchObject({ kind: "page", page: { label: "Zadatak" } });
    expect(resolve("/student/radni-prostor/a1/predaja", "student")).toMatchObject({ kind: "page", page: { label: "Predaja rada" } });
    expect(resolve("/student/dnevnik-prakse", "student")).toMatchObject({ kind: "page", page: { label: "Dnevnik prakse", current: "/student/dnevnik-prakse" } });
    expect(resolve("/student/dnevnik-prakse", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/gradivo-za-kodiranje", "student")).toMatchObject({ kind: "page", page: { label: "Gradivo za kodiranje", current: "/student/gradivo-za-kodiranje" } });
    expect(resolve("/student/gradivo-za-kodiranje", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/upitnici", "student")).toMatchObject({ kind: "page", page: { label: "Upitnici", current: "/student/upitnici" } });
    expect(resolve("/student/upitnici", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/rokovi-u-kalendar", "student")).toMatchObject({ kind: "page", page: { label: "Rokovi u kalendar", current: "/student/rokovi-u-kalendar" } });
    expect(resolve("/student/rokovi-u-kalendar", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/izvoz-kodiranja", "student")).toMatchObject({ kind: "page", page: { label: "Izvoz kodiranja", current: "/student/izvoz-kodiranja" } });
    expect(resolve("/student/izvoz-kodiranja", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/kodiranje", "student")).toMatchObject({ kind: "page", page: { label: "Kodiranje", current: "/student/moji-zadaci" } });
    expect(resolve("/student/kodiranje", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/zadatak/a1/moj-tim", "student")).toMatchObject({ kind: "page", page: { label: "Moj tim", current: "/student/moji-zadaci" } });
    expect(resolve("/student/zadatak/a1/moj-tim", "teacher")).not.toMatchObject({ kind: "page" });
    expect(resolve("/nastavnik/zadatak/a1/timovi", "teacher")).toMatchObject({ kind: "page", page: { label: "Timovi na zadatku" } });
    expect(resolve("/nastavnik/zadatak/a1/timovi", "student")).not.toMatchObject({ kind: "page" });
    expect(resolve("/nastavnik/radovi-uz-mentora/dnevnik-prakse", "teacher")).toMatchObject({ kind: "page", page: { current: "/nastavnik/radovi-uz-mentora" } });
    expect(resolve("/nastavnik/radovi-uz-mentora/dnevnik-prakse", "student")).not.toMatchObject({ kind: "page" });
    expect(resolve("/student/radni-prostor/a1/dnevnik-pristupa", "student")).toMatchObject({ kind: "page", page: { label: "Dnevnik pristupa" } });
    expect(resolve("/student/radni-prostor/a1/reprodukcija", "student")).toMatchObject({ kind: "page", page: { label: "Reprodukcija rada" } });
    expect(resolve("/student/upis-u-kolegij/k1", "student")).toMatchObject({ kind: "page", page: { label: "Upis u kolegij", current: "/student/upis-u-kolegij" } });
  });

  it("lead another role home, and leave unknown pages of them not found", () => {
    expect(resolve("/student/radni-prostor/a1/predaja", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    // NAZ-ULOGE-ADRESE: the teacher opens the notice at its own address, not the student's.
    expect(resolve("/student/zadatak/izm-1", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/nastavnik/zadatak/izm-1", "teacher")).toMatchObject({ kind: "page" });
    expect(resolve("/student/zadatak/izm-1", "admin")).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
    expect(resolve("/rad/a1/nesto", "student")).toEqual({ kind: "notFound" });
  });

  it("open in the app from a screen's link", () => {
    expect(internalRoute("/student/zadatak/izm-1", "/aplikacija")).toBe("/student/zadatak/izm-1");
    expect(internalRoute("/aplikacija/student/radni-prostor/a1/predaja", "/aplikacija")).toBe("/student/radni-prostor/a1/predaja");
  });
});

describe("the teacher's pages of Ductus app/", () => {
  it("open for a teacher under any id, and lead a student home", () => {
    // Daniel 3. 12.: a work's views sit under "Moji kolegiji", so the rail marks a place.
    expect(resolve("/nastavnik/rad/r1", "teacher")).toMatchObject({ kind: "page", page: { label: "Rad uživo", current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/rad/r1/reprodukcija", "teacher")).toMatchObject({ kind: "page", page: { label: "Reprodukcija rada", current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/rad/r1/konzultacije", "teacher")).toMatchObject({ kind: "page", page: { current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/zadatak/novi", "teacher")).toMatchObject({ kind: "page", page: { current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/zadatak/z1/uredi", "teacher")).toMatchObject({ kind: "page", page: { label: "Nova verzija zadatka" } });
    expect(resolve("/nastavnik/zadatak/z1/rad/d1/jezik", "teacher")).toMatchObject({ kind: "page", page: { label: "Jezik rada jednog studenta" } });
    expect(resolve("/nastavnik/rad/r1", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    // NAZ-ULOGE-ADRESE: the teacher's address of an assignment's notice.
    expect(resolve("/nastavnik/zadatak/z1", "teacher")).toMatchObject({ kind: "page", page: { path: "/nastavnik/zadatak/[assignmentId]" } });
    expect(resolve("/nastavnik/zadatak/z1/nepostojece", "teacher")).toEqual({ kind: "notFound" });
  });

  it("open the submissions of one assignment to a teacher only (PIL-D2-PREDAJE)", () => {
    expect(PAGES.some((p) => p.path === "/nastavnik/zadatak/[assignmentId]/predaje")).toBe(true);
    expect(resolve("/nastavnik/zadatak/z1/predaje", "teacher")).toMatchObject({ kind: "page", page: { label: "Predaje zadatka", current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/zadatak/z1/predaje", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/nastavnik/zadatak/z1/predaje", "admin")).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
    expect(resolve("/nastavnik/zadatak/z1/predaje", null)).toEqual({ kind: "redirect", to: "/" });
    expect(internalRoute("/aplikacija/nastavnik/zadatak/z1/predaje", "/aplikacija")).toBe("/nastavnik/zadatak/z1/predaje");
  });
});

describe("Kolegiji i kodovi za upis (FUN-NAV-KOLEGIJI-KODOVI)", () => {
  it("is its own page with its own kind and current, not N-01", () => {
    const page = PAGES.find((p) => p.path === "/nastavnik/kolegiji-i-kodovi");
    expect(page).toMatchObject({ kind: "teacherCourseCodes", current: "/nastavnik/kolegiji-i-kodovi", label: "Kolegiji i kodovi za upis", roles: ["teacher"] });
    expect(PAGES.filter((p) => p.kind === "teacherCourses").map((p) => p.path)).toEqual(["/nastavnik/moji-kolegiji"]);
    expect(resolve("/nastavnik/kolegiji-i-kodovi", "teacher")).toMatchObject({ kind: "page", page: { kind: "teacherCourseCodes", current: "/nastavnik/kolegiji-i-kodovi" } });
  });
  it("has the guard of /nastavnik: the teacher only, every other role and a signed-out visitor is led away", () => {
    const home = PAGES.find((p) => p.path === "/nastavnik/moji-kolegiji");
    expect(PAGES.find((p) => p.path === "/nastavnik/kolegiji-i-kodovi")?.roles).toEqual(home?.roles);
    expect(PAGES.find((p) => p.path === "/nastavnik/kolegiji-i-kodovi")?.accounts).toEqual(home?.accounts);
    for (const role of ["student", "admin", null] as const) {
      expect(resolve("/nastavnik/kolegiji-i-kodovi", role)).toEqual(resolve("/nastavnik/moji-kolegiji", role));
      expect(resolve("/nastavnik/kolegiji-i-kodovi", role)).not.toMatchObject({ kind: "page" });
    }
  });
});

describe("the course aggregate (PIL-K-ZBIRNO)", () => {
  it("is a page of PAGES for a teacher only, under the course", () => {
    expect(PAGES.some((p) => p.path === "/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled")).toBe(true);
    expect(resolve("/nastavnik/moji-kolegiji/k1/zbirni-pregled", "teacher")).toMatchObject({ kind: "page", page: { label: "Zbirni pregled kolegija", current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/moji-kolegiji/k1/zbirni-pregled", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/nastavnik/moji-kolegiji/k1/zbirni-pregled", null)).toEqual({ kind: "redirect", to: "/" });
    expect(internalRoute("/aplikacija/nastavnik/moji-kolegiji/k1/zbirni-pregled", "/aplikacija")).toBe("/nastavnik/moji-kolegiji/k1/zbirni-pregled");
  });
});

describe("the student data export (WEB-1302)", () => {
  it("opens for the administrator and for a signed-in account without a role of its own", () => {
    expect(resolve("/ustanova/izvoz-podataka", "admin")).toMatchObject({ kind: "page", page: { label: "Izvoz podataka studenta" } });
    expect(resolve("/ustanova/izvoz-podataka", null)).toMatchObject({ kind: "page", page: { label: "Izvoz podataka studenta" } });
  });
});

describe("the operator's page (WEB-NUZ-OPERATER, NF-7 OA-1)", () => {
  it("is the operator's home instead of the screen without a role", () => {
    // OP-MREZNI-POCETNA: not the pilot's measures (403 for this account) but the system health, which it may read.
    expect(NETWORK_ENGINEER_START).toBe(SYSTEM_HEALTH);
    expect(resolve("/", null, ["network_engineer"])).toEqual({ kind: "redirect", to: SYSTEM_HEALTH });
    expect(resolve("/", null, [])).toEqual({ kind: "noRole" });
    expect(resolve("/", "admin", ["institution_admin", "network_engineer"])).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
  });

  it("opens for the platform's operator only, whatever the shell role (ops.pilot-metrics.get)", () => {
    expect(resolve(OPERATOR_HOME, null, ["operator"])).toMatchObject({ kind: "page", page: { label: "Mjerila pilota" } });
    expect(resolve(OPERATOR_HOME, "teacher", ["teacher", "operator"])).toMatchObject({ kind: "page", page: { path: OPERATOR_HOME } });
    expect(resolve(OPERATOR_HOME, null, ["network_engineer"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_HOME, "admin", ["institution_admin"])).toEqual({ kind: "redirect", to: NO_ACCESS });
  });

  it("refuses every other account, never leading it home", () => {
    expect(NO_ACCESS).toBe("/nema-ovlasti?kind=denied");
    expect(resolve(OPERATOR_HOME, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_HOME, "student", ["student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_HOME, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
    // Without the account kinds (an older caller), the page stays refused.
    expect(resolve(OPERATOR_HOME, "admin")).toEqual({ kind: "redirect", to: NO_ACCESS });
  });

  it("leads the operator from another role's page to its own home, and keeps the pages open to everyone", () => {
    expect(resolve("/ustanova/pregled", null, ["network_engineer"])).toEqual({ kind: "redirect", to: "/" });
    expect(resolve("/kako-radi", null, ["network_engineer"])).toMatchObject({ kind: "page" });
    expect(resolve("/profil", null, ["network_engineer"])).toMatchObject({ kind: "page" });
  });

  it("forwards /operater to the first page the account may open (WEB-OPERATER-POCETNA)", () => {
    expect(OPERATOR_INDEX).toBe("/operater");
    expect(resolve(OPERATOR_INDEX, null, ["operator"])).toEqual({ kind: "redirect", to: OPERATOR_HOME });
    expect(resolve(OPERATOR_INDEX, "teacher", ["teacher", "operator"])).toEqual({ kind: "redirect", to: OPERATOR_HOME });
    expect(resolve(OPERATOR_INDEX, null, ["app_admin"])).toEqual({ kind: "redirect", to: EDITOR_REPAIR });
    expect(resolve(OPERATOR_INDEX, null, ["network_engineer"])).toEqual({ kind: "redirect", to: SYSTEM_HEALTH });
    expect(resolve(OPERATOR_INDEX, "admin", ["institution_admin", "network_engineer"])).toEqual({ kind: "redirect", to: SYSTEM_HEALTH });
    expect(resolve(OPERATOR_INDEX, "admin", ["institution_admin"])).toEqual({ kind: "redirect", to: SYSTEM_HEALTH });
    expect(resolve(OPERATOR_INDEX, "teacher", ["teacher"])).toEqual({ kind: "notFound" });
    expect(resolve(OPERATOR_INDEX, "student", ["student"])).toEqual({ kind: "notFound" });
    expect(resolve(OPERATOR_INDEX, null, [])).toEqual({ kind: "notFound" });
    // Without the account kinds (an older caller), there is nothing to forward to.
    expect(resolve(OPERATOR_INDEX, "admin")).toEqual({ kind: "notFound" });
    expect(publicPage(OPERATOR_INDEX)).toBeNull();
  });

  it("is a page of the host, opened in the app, not a public page", () => {
    expect(publicPage(OPERATOR_HOME)).toBeNull();
    expect(internalRoute(`/aplikacija${OPERATOR_HOME}`, "/aplikacija")).toBe(OPERATOR_HOME);
    // The operator's own pages and the live sessions are kept by account kind.
    expect(PAGES.filter((p) => p.accounts !== undefined).map((p) => p.path)).toEqual(["/operater/izlazak-ustanove", OPERATOR_HOME, CONSUMPTION, INSTITUTIONS, SYSTEM_HEALTH, SYSTEM_TOPOLOGY, INFRASTRUCTURE, SYSTEM_EVENTS, OPERATOR_LOG, ALARMS, SECURITY_KEY, LIVE_SESSIONS, OPERATOR_TOOLS, OPERATOR_SETTINGS, OPERATOR_GUIDE, APP_SWITCH, EDITOR_REPAIR, LEGAL_ADDENDUM_PROPOSALS, INFRASTRUCTURE_PERMISSION]);
  });
});

describe("the live sessions (WEB-OP-SESIJE-UZIVO)", () => {
  it("open for the operator and for the faculty's administrator, whatever the shell role", () => {
    expect(resolve(LIVE_SESSIONS, null, ["operator"])).toMatchObject({ kind: "page", page: { path: LIVE_SESSIONS } });
    expect(resolve(LIVE_SESSIONS, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: LIVE_SESSIONS } });
    expect(resolve(LIVE_SESSIONS, "teacher", ["teacher", "operator"])).toMatchObject({ kind: "page", page: { path: LIVE_SESSIONS } });
  });

  it("refuse a network engineer, a teacher, a student and an account without a kind, never leading them home", () => {
    expect(resolve(LIVE_SESSIONS, null, ["network_engineer"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(LIVE_SESSIONS, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(LIVE_SESSIONS, "student", ["student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(LIVE_SESSIONS, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(publicPage(LIVE_SESSIONS)).toBeNull();
  });
});

describe("the system topology, its own page again (OPR-TOP-1)", () => {
  it("opens for the operator and the faculty's administrator, with the same accounts as the system state", () => {
    expect(PAGES.some((p) => p.path === SYSTEM_TOPOLOGY)).toBe(true);
    expect(Object.hasOwn(MOVED_FROM_OPERATOR, SYSTEM_TOPOLOGY)).toBe(false);
    for (const [role, accounts] of [[null, ["network_engineer"]], ["admin", ["institution_admin"]]] as const) {
      expect(resolve(SYSTEM_TOPOLOGY, role, accounts)).toMatchObject({ kind: "page", page: { path: SYSTEM_TOPOLOGY } });
      expect(resolve(SYSTEM_HEALTH, role, accounts)).toMatchObject({ kind: "page", page: { path: SYSTEM_HEALTH } });
    }
  });

  it("refuses a teacher, a student and an account without a kind", () => {
    for (const path of [SYSTEM_TOPOLOGY, SYSTEM_HEALTH]) {
      expect(resolve(path, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, "student", ["student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
    }
  });
});

describe("the faculty's pages that left the operator's (NF-O-STRANICE-PRAVA)", () => {
  const MOVED = [ACTION_LOG, PROBLEM_REPORTS, INSTITUTION_BRANDING] as const;

  it("live in the administrator's shell under /ustanova", () => {
    expect(MOVED).toEqual(["/ustanova/dnevnik-radnji", "/ustanova/prijave-problema", "/ustanova/znak-ustanove"]);
    expect(resolve(ACTION_LOG, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { label: "Dnevnik radnji", current: ACTION_LOG } });
    expect(resolve(PROBLEM_REPORTS, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { label: "Prijave problema", current: PROBLEM_REPORTS } });
    expect(resolve(INSTITUTION_BRANDING, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { label: "Znak ustanove", roles: ["admin"] } });
    // An account that is both keeps the administrator's shell role, so it opens them too.
    for (const path of MOVED) expect(resolve(path, "admin", ["institution_admin", "network_engineer"])).toMatchObject({ kind: "page", page: { path } });
  });

  // Access is the administrator's alone, by shell role (the server refuses the operator these reads): the
  // operator's bar (Figma 7. 12.) does not list them and nothing here widens who may open them.
  it("stay closed to the operator-only account, which is led to its own home", () => {
    for (const path of MOVED) expect(resolve(path, null, ["network_engineer"])).toEqual({ kind: "redirect", to: "/" });
    expect(resolve("/", null, ["network_engineer"])).toEqual({ kind: "redirect", to: SYSTEM_HEALTH });
  });

  it("lead a teacher and a student home and an account without a role to the start, and are no public pages", () => {
    for (const path of MOVED) {
      expect(resolve(path, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
      expect(resolve(path, "student", ["student"])).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
      expect(resolve(path, null, [])).toEqual({ kind: "redirect", to: "/" });
      expect(publicPage(path)).toBeNull();
    }
  });

  it("keep their administrator pages as before: no account gate, the administrator's back link", () => {
    for (const path of [ACTION_LOG, PROBLEM_REPORTS]) {
      expect(PAGES.find((p) => p.path === path)).toMatchObject({ roles: ["admin"] });
      expect(PAGES.find((p) => p.path === path)?.accounts).toBeUndefined();
    }
  });

  it("forward the old /operater addresses to the new ones, for every account, and keep them in the app", () => {
    expect(MOVED_FROM_OPERATOR).toEqual({
      "/operater/dnevnik-konzole": OPERATOR_LOG,
      "/operater/dnevnik-radnji": ACTION_LOG,
      "/operater/prijave-problema": PROBLEM_REPORTS,
      "/operater/znak-ustanove": INSTITUTION_BRANDING,
    });
    for (const [old, now] of Object.entries(MOVED_FROM_OPERATOR)) {
      for (const [role, accounts] of [["admin", ["institution_admin"]], [null, ["network_engineer"]], ["teacher", ["teacher"]], [null, []]] as const) {
        expect(resolve(old, role, accounts)).toEqual({ kind: "redirect", to: now });
      }
      expect(publicPage(old)).toBeNull();
      expect(PAGES.some((p) => p.path === old)).toBe(false);
      expect(internalRoute(`/aplikacija${old}`, "/aplikacija")).toBe(old);
      expect(internalRoute(old, "/aplikacija")).toBe(old);
    }
    // Only these four: the operator's own pages and an unknown /operater path are not forwarded.
    expect(resolve(SYSTEM_HEALTH, null, ["network_engineer"])).toMatchObject({ kind: "page", page: { path: SYSTEM_HEALTH } });
    expect(resolve("/operater/nepostojece", null, ["network_engineer"])).toEqual({ kind: "notFound" });
    expect(resolve("/operater/constructor", "admin", ["institution_admin"])).toEqual({ kind: "notFound" });
  });

  it("send the administrator's /operater to the first page the server lets them read", () => {
    expect(resolve(OPERATOR_INDEX, "admin", ["institution_admin"])).toEqual({ kind: "redirect", to: "/operater/stanje-sustava" });
  });
});

// ARH-B2: the accounts the server admits to each page's reads (Institution_server server/contracts/routes), written out
// here and not taken from routes.ts, so a widened list fails. It narrows QA-ADMIN-VIDI-OPERATER (10. 12.) to what the
// server serves, as Daniel confirmed on 21. 12.: the faculty's administrator keeps the pages it can read.
describe("the pages kept by account, for every kind of account (ARH-B2)", () => {
  const OPERATOR_PAGES = [OPERATOR_HOME, CONSUMPTION, SYSTEM_EVENTS, OPERATOR_LOG, SECURITY_KEY, SYSTEM_HEALTH, INFRASTRUCTURE, LIVE_SESSIONS, OPERATOR_TOOLS, OPERATOR_SETTINGS, OPERATOR_GUIDE] as const;
  const MOVED_OLD = ["/operater/prijave-problema", "/operater/znak-ustanove", "/operater/dnevnik-radnji"] as const;
  const SERVER_ADMITS: Readonly<Record<string, readonly AccountKind[]>> = {
    "/operater/mjerila-pilota": ["operator"],
    "/operater/potrosnja": ["operator"],
    [INSTITUTIONS]: ["operator"],
    "/operater/izlazak-ustanove": ["operator"],
    "/operater/dogadaji": ["operator"],
    "/operater/dnevnik-operatera": ["operator"],
    [ALARMS]: ["operator"],
    [APP_SWITCH]: ["operator"],
    [INFRASTRUCTURE_PERMISSION]: ["operator"],
    [EDITOR_REPAIR]: ["app_admin"],
    [LEGAL_ADDENDUM_PROPOSALS]: ["operator", "app_admin"],
    "/operater/aktivne-sesije": ["operator", "institution_admin"],
    "/operater/stanje-sustava": ["operator", "network_engineer", "institution_admin"],
    [SYSTEM_TOPOLOGY]: ["operator", "network_engineer", "institution_admin"],
    "/operater/infrastruktura": ["operator", "network_engineer", "institution_admin"],
    "/operater/sigurnosni-kljuc": ["operator", "network_engineer", "institution_admin", "app_admin"],
    "/operater/alati": ["network_engineer", "institution_admin"],
    "/operater/postavke": ["network_engineer", "institution_admin", "app_admin"],
    "/operater/upute": ["network_engineer", "institution_admin"],
  };
  const KINDS = ["student", "teacher", "institution_admin", "network_engineer", "operator", "app_admin"] as const satisfies readonly AccountKind[];
  /** Every set of kinds an account can hold (64, the empty one included). */
  const ACCOUNTS = Array.from({ length: 2 ** KINDS.length }, (_, mask) => KINDS.filter((_kind, bit) => (mask & (1 << bit)) !== 0));

  it("the table names every page kept by account and nothing else", () => {
    expect(Object.keys(SERVER_ADMITS).sort()).toEqual(PAGES.filter((p) => p.accounts !== undefined).map((p) => p.path).sort());
  });

  it.each(Object.entries(SERVER_ADMITS))("%s opens to an account holding a kind the server admits, and to no other", (path, admitted) => {
    for (const accounts of ACCOUNTS) {
      const opens = accounts.some((kind) => admitted.includes(kind));
      for (const role of ["student", "teacher", "admin", null] as const) {
        const got = resolve(path, role, accounts);
        if (opens) expect(got, `${role} ${accounts}`).toMatchObject({ kind: "page", page: { path } });
        else expect(got, `${role} ${accounts}`).toEqual({ kind: "redirect", to: NO_ACCESS });
      }
    }
  });

  it("no account's start, /operater or bar leads to a page that refuses it", () => {
    for (const accounts of ACCOUNTS) {
      const role = shellRole(accounts.find((kind) => kind === "institution_admin") ?? accounts.find((kind) => kind === "teacher") ?? accounts.find((kind) => kind === "student") ?? null);
      for (const from of ["/", OPERATOR_INDEX]) {
        const to = resolve(from, role, accounts);
        if (to.kind === "redirect") expect(resolve(to.to, role, accounts), `${from} ${accounts}`).toMatchObject({ kind: "page" });
      }
      for (const bar of ["operator", role] as const) {
        for (const item of placesFor(bar, undefined, accounts)) {
          if (item.href.startsWith("/operater/")) expect(resolve(item.href, role, accounts), `${item.href} ${accounts}`).toMatchObject({ kind: "page" });
        }
      }
    }
  });

  it("refuse a teacher, a student, an account that is both, a signed-in account without a kind and an older caller (NO_ACCESS)", () => {
    for (const path of OPERATOR_PAGES) {
      expect(resolve(path, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, "teacher", ["teacher", "student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, "student", ["student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
      // The shell role alone never opens them: the account kind does.
      expect(resolve(path, "admin")).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(resolve(path, "admin", [])).toEqual({ kind: "redirect", to: NO_ACCESS });
      expect(publicPage(path)).toBeNull();
    }
  });

  it("bring the administrator to the moved problem reports and institution's mark from their old /operater address", () => {
    for (const old of MOVED_OLD) {
      const to = MOVED_FROM_OPERATOR[old] ?? "";
      expect(resolve(old, "admin", ["institution_admin"])).toEqual({ kind: "redirect", to });
      expect(resolve(to, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: to } });
    }
  });

  it("give the operator nothing new: the faculty's pages stay closed to an account of the operator or the network engineer alone", () => {
    for (const path of [ACTION_LOG, PROBLEM_REPORTS, INSTITUTION_BRANDING, "/ustanova/pregled", "/ustanova/korisnici"]) {
      expect(resolve(path, null, ["network_engineer"])).toEqual({ kind: "redirect", to: "/" });
      expect(resolve(path, null, ["operator"])).toEqual({ kind: "redirect", to: "/" });
    }
  });

  it("open the settings and the key they link to to the application's administrator without another role, and nothing else of the network's (SRV #1860)", () => {
    for (const role of [null, "student", "teacher"] as const) {
      for (const path of [OPERATOR_SETTINGS, SECURITY_KEY]) expect(resolve(path, role, ["app_admin"])).toMatchObject({ kind: "page", page: { path } });
      for (const path of [OPERATOR_TOOLS, OPERATOR_GUIDE, SYSTEM_HEALTH, INFRASTRUCTURE]) {
        expect(resolve(path, role, ["app_admin"])).toEqual({ kind: "redirect", to: NO_ACCESS });
      }
    }
    expect(barFor(OPERATOR_SETTINGS, null, ["app_admin"])).toBe("operator");
    // Their start stays the page that is theirs alone.
    expect(resolve(OPERATOR_INDEX, null, ["app_admin"])).toEqual({ kind: "redirect", to: EDITOR_REPAIR });
  });

  it("list in the administrator's bar the /operater places the server admits them to, under their own bar", () => {
    const places = placesFor("admin", undefined, ["institution_admin"]);
    expect(places.map((item) => item.href).filter((href) => href.startsWith("/operater/"))).toEqual([SECURITY_KEY, SYSTEM_HEALTH, INFRASTRUCTURE, LIVE_SESSIONS, OPERATOR_TOOLS, OPERATOR_SETTINGS, OPERATOR_GUIDE]);
    for (const item of places) {
      expect(resolve(item.href, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: item.href } });
    }
    // Everything that is not an /operater place stays in the bar.
    expect(places.filter((item) => !item.href.startsWith("/operater/"))).toEqual(navFor("admin").filter((item) => !item.href.startsWith("/operater/")));
    for (const path of OPERATOR_PAGES) {
      expect(barFor(path, "admin", ["institution_admin"])).toBe("admin");
      expect(barFor(path, null, ["network_engineer"])).toBe("operator");
      expect(barFor(path, null, ["operator"])).toBe("operator");
    }
  });
});

describe("barFor (Figma 7. 12.)", () => {
  it("gives the operator's bar on its own pages, when the account is an operator's", () => {
    for (const path of [OPERATOR_HOME, SYSTEM_HEALTH, SYSTEM_EVENTS, OPERATOR_LOG, SECURITY_KEY, LIVE_SESSIONS, OPERATOR_TOOLS, OPERATOR_SETTINGS]) {
      expect(barFor(path, null, ["network_engineer"])).toBe("operator");
    }
  });

  it("keeps the administrator's bar on the live sessions they share with the operator", () => {
    expect(barFor(LIVE_SESSIONS, "admin", ["institution_admin"])).toBe("admin");
    expect(barFor(LIVE_SESSIONS, "admin", ["institution_admin", "network_engineer"])).toBe("admin");
  });

  it("lists only places the account may open, for each account that has the bar", () => {
    const listed = (kind: AccountKind) => placesFor("operator", undefined, [kind]).map((item) => item.href);
    expect(listed("operator")).toEqual([OPERATOR_HOME, SYSTEM_EVENTS, OPERATOR_LOG, SECURITY_KEY, SYSTEM_HEALTH, INFRASTRUCTURE, LIVE_SESSIONS, LEGAL_ADDENDUM_PROPOSALS]);
    expect(listed("network_engineer")).toEqual([SECURITY_KEY, SYSTEM_HEALTH, INFRASTRUCTURE, OPERATOR_TOOLS, OPERATOR_SETTINGS, OPERATOR_GUIDE]);
    expect(listed("app_admin")).toEqual([SECURITY_KEY, OPERATOR_SETTINGS, EDITOR_REPAIR, LEGAL_ADDENDUM_PROPOSALS]);
    for (const kind of ["operator", "network_engineer", "app_admin"] as const) {
      for (const href of listed(kind)) expect(resolve(href, null, [kind])).toMatchObject({ kind: "page", page: { path: href, current: href } });
    }
  });

  it("lists exactly the operator's twelve places (MI-ALATI-WEB added the tools, MI-POSTAVKE the settings, MI-UPUTE the guide, DIZ-INFRA the board, ARH-D3 the legal addenda), none of them an /ustanova page", () => {
    expect(navFor("operator").map((item) => item.href)).toEqual([OPERATOR_HOME, SYSTEM_EVENTS, OPERATOR_LOG, SECURITY_KEY, SYSTEM_HEALTH, INFRASTRUCTURE, LIVE_SESSIONS, OPERATOR_TOOLS, OPERATOR_SETTINGS, EDITOR_REPAIR, LEGAL_ADDENDUM_PROPOSALS, OPERATOR_GUIDE]);
    expect(barFor(ACTION_LOG, null, ["network_engineer"])).toBe(null);
  });

  it("keeps the role's own bar for everyone else and for the pages the operator's bar does not hold", () => {
    expect(barFor(ACTION_LOG, "admin", ["institution_admin"])).toBe("admin");
    expect(barFor(PROBLEM_REPORTS, "admin", ["institution_admin"])).toBe("admin");
    expect(barFor("/ustanova/pregled", "admin", ["institution_admin", "network_engineer"])).toBe("admin");
    expect(barFor("/nastavnik/moji-kolegiji", "teacher", ["teacher"])).toBe("teacher");
    expect(barFor("/student/moji-zadaci", "student")).toBe("student");
    expect(barFor("/profil", null, ["network_engineer"])).toBeNull();
  });
});

describe("publicPage", () => {
  it("gives the pages opened without a session: Stanje sustava, Prijava and Nema ovlasti", () => {
    expect(publicPage("/stanje")).toMatchObject({ label: "Stanje sustava" });
    expect(publicPage("/prijava")).toMatchObject({ label: "Prijava" });
    expect(publicPage("/nema-ovlasti")).toMatchObject({ label: "Nema ovlasti" });
    expect(publicPage("/o-aplikaciji")).toMatchObject({ label: "O aplikaciji" });
    expect(publicPage("/izvoz-podataka/izmisljeni-token")).toMatchObject({ label: "Izvoz mojih podataka" });
    expect(publicPage("/provjera")).toMatchObject({ label: "Provjera potvrde" });
    expect(publicPage("/naslovnica")).toMatchObject({ label: "Ductura, početna" });
    expect(publicPage("/izvoz-podataka")).toBeNull();
    expect(publicPage("/ustanova/izvoz-podataka")).toBeNull();
    expect(publicPage("/student/moji-zadaci")).toBeNull();
    // Figma 7. 12.: Kako Ductura radi is a standalone public page for everyone, with no bar even when signed in.
    expect(publicPage("/kako-radi")).toMatchObject({ public: true, roles: [] });
    expect(publicPage("/kako-radi")?.shellWhenSignedIn).toBeUndefined();
    expect(publicPage("/stanje")?.shellWhenSignedIn).toBeUndefined();
    expect(publicPage("/")).toBeNull();
  });
});

describe("crumbsOf", () => {
  it("gives the role's home no crumb and other pages their label", () => {
    const home = PAGES.find((p) => p.path === "/student/moji-zadaci")!;
    const courses = PAGES.find((p) => p.path === "/student/moji-kolegiji")!;
    expect(crumbsOf(home, "student")).toEqual([]);
    expect(crumbsOf(courses, "student")).toEqual([courses.label]);
  });
});

describe("parentOf (VIZ-MOB-TRAKA-1)", () => {
  it("gives the role's home no way back", () => {
    expect(parentOf("/student/moji-zadaci", "student")).toBeNull();
    expect(parentOf("/nastavnik/moji-kolegiji", "teacher")).toBeNull();
  });
  it("leads to the nearest page above the route, keeping its own segments", () => {
    expect(parentOf("/student/moji-kolegiji", "student")?.path).toBe("/student/moji-zadaci");
    expect(parentOf("/student/radni-prostor/42/predaja/izjava", "student")?.path).toBe("/student/radni-prostor/42/predaja");
    expect(parentOf("/student/zadatak/5/recenzija-radova/primljene", "student")?.path).toBe("/student/zadatak/5/recenzija-radova");
  });
  it("skips segments no page has and pages the role may not open, ending at the role's home", () => {
    const up = parentOf("/nastavnik/moji-kolegiji/7/popis-studenata", "teacher")!;
    expect(up.path.startsWith("/nastavnik/moji-kolegiji")).toBe(true);
    expect(up.page.roles.length === 0 || up.page.roles.includes("teacher")).toBe(true);
    expect(parentOf("/student/upis-u-kolegij/9", "student")?.path).toBe(PAGES.some((p) => p.path === "/student/upis-u-kolegij") ? "/student/upis-u-kolegij" : "/student/moji-zadaci");
  });
});

describe("internalRoute", () => {
  it("opens the shell's links and the screens' links in the app", () => {
    expect(internalRoute("/aplikacija/student/moji-zadaci", "/aplikacija")).toBe("/student/moji-zadaci");
    expect(internalRoute("/aplikacija/", "/aplikacija")).toBe("/");
    expect(internalRoute("/student/moji-kolegiji", "/aplikacija")).toBe("/student/moji-kolegiji");
    // WEB-2111: the receipt's link to the check keeps the QR fragment.
    expect(internalRoute("/aplikacija/provjera#r=a&o=b", "/aplikacija")).toBe("/provjera#r=a&o=b");
    expect(internalRoute("/student/upis-u-kolegij?kod=1#x", "/aplikacija")).toBe("/student/upis-u-kolegij");
    expect(internalRoute("/", "/aplikacija")).toBe("/");
  });

  it("leaves other origins, the admin and the server to the browser", () => {
    expect(internalRoute("https://example.org/zadaci", "/aplikacija")).toBeNull();
    expect(internalRoute("//example.org/zadaci", "/aplikacija")).toBeNull();
    expect(internalRoute("/admin/prijava", "/aplikacija")).toBeNull();
    expect(internalRoute("/app/web/zadaci", "/aplikacija")).toBeNull();
    expect(internalRoute("/app/chrome/zadaci", "/aplikacija")).toBeNull();
    expect(internalRoute("#sadrzaj", "/aplikacija")).toBeNull();
  });
});

// WEB-V22-RUTE: the three routes of the trial ISVU link (invented ids only).
describe("the ISVU routes (WEB-V22-RUTE)", () => {
  const course = "11111111-1111-4111-8111-111111111111";
  const grades = `/nastavnik/moji-kolegiji/${course}/izvoz-ocjena-u-isvu`;

  it("opens the import for the administrator only, leading other roles home", () => {
    expect(resolve("/ustanova/isvu", "admin")).toMatchObject({ kind: "page", page: { path: "/ustanova/isvu", current: "/ustanova/isvu" } });
    expect(resolve("/ustanova/isvu", "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve("/ustanova/isvu", "teacher")).toEqual({ kind: "redirect", to: "/nastavnik/moji-kolegiji" });
    expect(resolve("/ustanova/isvu", null)).toEqual({ kind: "redirect", to: "/" });
  });

  it("opens the grade export for the teacher only; any course id resolves and does not throw", () => {
    expect(resolve(grades, "teacher")).toMatchObject({ kind: "page", page: { current: "/nastavnik/moji-kolegiji" } });
    expect(resolve("/nastavnik/moji-kolegiji/ne-postoji/izvoz-ocjena-u-isvu", "teacher")).toMatchObject({ kind: "page" });
    expect(resolve("/nastavnik/kolegiji//isvu-ocjene", "teacher")).toEqual({ kind: "notFound" });
    expect(resolve(grades, "student")).toEqual({ kind: "redirect", to: "/student/moji-zadaci" });
    expect(resolve(grades, "admin")).toEqual({ kind: "redirect", to: "/ustanova/pregled" });
  });

  it("opens the entry from Studomat without a session, next to /prijava", () => {
    expect(publicPage("/ulaz/studomat")).toMatchObject({ public: true, roles: [] });
    expect(publicPage("/prijava")).not.toBeNull();
    expect(publicPage("/ulaz")).toBeNull();
    expect(publicPage("/ulaz/studomat/x")).toBeNull();
    for (const role of ["student", "teacher", "admin"] as const) expect(resolve("/ulaz/studomat", role)).toMatchObject({ kind: "page" });
  });

  it("leaves the route as an app link, so the host opens it without a reload", () => {
    expect(internalRoute("/aplikacija/ulaz/studomat", "/aplikacija")).toBe("/ulaz/studomat");
    expect(internalRoute("/ustanova/isvu", "/aplikacija")).toBe("/ustanova/isvu");
  });
});

describe("MI-UPUTE: the operator's handbook", () => {
  it("opens for the network engineer and the institution administrator, and a teacher, student or signed-out visitor is sent to no-access", () => {
    expect(resolve(OPERATOR_GUIDE, null, ["network_engineer"])).toMatchObject({ kind: "page", page: { path: OPERATOR_GUIDE } });
    expect(resolve(OPERATOR_GUIDE, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: OPERATOR_GUIDE } });
    expect(resolve(OPERATOR_GUIDE, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_GUIDE, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(publicPage(OPERATOR_GUIDE)).toBeNull();
  });
});

// ARH-E8 (plan ARHITEKTURA-ULOGA, D-199): one operator log of actions, and the institution's own view of operator actions.
describe("the operator's log of actions and the institution's view of operator actions (ARH-E8)", () => {
  const OPERATOR_ACTIONS = "/ustanova/radnje-operatera";

  it("keep a single operator page over ops.action-log.get; the old console address forwards to it", () => {
    expect(PAGES.filter((p) => p.path.startsWith("/operater/dnevnik-")).map((p) => p.path)).toEqual([OPERATOR_LOG]);
    expect(resolve("/operater/dnevnik-konzole", null, ["network_engineer"])).toEqual({ kind: "redirect", to: OPERATOR_LOG });
    expect(resolve(OPERATOR_LOG, null, ["operator"])).toMatchObject({ kind: "page", page: { path: OPERATOR_LOG } });
    expect(resolve(OPERATOR_LOG, null, ["network_engineer"])).toEqual({ kind: "redirect", to: NO_ACCESS });
  });

  it("open the institution's view to its administrator alone", () => {
    expect(PAGES.find((p) => p.path === OPERATOR_ACTIONS)).toMatchObject({ roles: ["admin"] });
    expect(PAGES.find((p) => p.path === OPERATOR_ACTIONS)?.accounts).toBeUndefined();
    expect(resolve(OPERATOR_ACTIONS, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: OPERATOR_ACTIONS } });
    for (const [role, accounts] of [["teacher", ["teacher"]], ["student", ["student"]], [null, ["network_engineer"]], [null, []]] as const) {
      expect(resolve(OPERATOR_ACTIONS, role, accounts)).not.toMatchObject({ kind: "page" });
    }
    expect(publicPage(OPERATOR_ACTIONS)).toBeNull();
  });
});
