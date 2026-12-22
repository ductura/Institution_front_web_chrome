// Ported from Ductus src/components/shell/nav.test.ts at 078c780f (DAN-753);
// the two checks against app/ wait for the web's routes (E-0.3, 2.c6).
import { describe, expect, it } from "vitest";

import { accountPlace, appHref, homeHref, navFor, offersProblemReport } from "./nav";

// #802 part B, QA (4), and D-202 t. 2: the brand and "Početna" lead to the
// home of the signed-in person's role.
describe("homeHref", () => {
  it("leads a teacher to /nastavnik, a student to S01 on /zadaci (D-180) and no role to /", () => {
    expect(homeHref("teacher")).toBe("/nastavnik/moji-kolegiji");
    expect(homeHref("student")).toBe("/student/moji-zadaci");
    expect(homeHref(null)).toBe("/");
  });

  it("never leads to the workspace, the package's homeHref (D-202 t. 2)", () => {
    for (const role of ["teacher", "student", null] as const) {
      expect(homeHref(role).startsWith("/student/nastavi-pisati"), String(role)).toBe(false);
    }
  });
});

// I3 and QA criterion (e) of the shell contract (#476 6314969336).
describe("navFor", () => {
  it("gives a teacher only teacher items and a student only student items", () => {
    const teacher = navFor("teacher").map((item) => item.href);
    const student = navFor("student").map((item) => item.href);
    expect(teacher.every((href) => href.startsWith("/nastavnik/"))).toBe(true);
    expect(student.some((href) => href.startsWith("/nastavnik/"))).toBe(false);
    expect(student.every((href) => href.startsWith("/student/"))).toBe(true);
    expect(teacher.filter((href) => student.includes(href))).toEqual([]);
  });

  it("gives a student her assignments and, from DAN-344 (S02), her courses", () => {
    const student = navFor("student").map((item) => item.href);
    // FUN-MOJ-TJEDAN: the week plan sits right after the assignments.
    expect(student.slice(0, 3)).toEqual(["/student/moji-zadaci", "/student/moj-tjedan", "/student/moji-kolegiji"]);
  });

  it("gives a teacher, from DAN-492 (N-16), the works the teacher mentors", () => {
    expect(navFor("teacher")).toContainEqual({ href: "/nastavnik/radovi-uz-mentora", label: "Radovi uz mentora" });
  });

  // DAN-1082 (owner, 18. 11. 2026.): the teacher's rail holds places only;
  // A-9 (owner, 19. 11. 2026., #2028 c.6997707653) adds "Zbirni" as the fourth; NF-N-KAL-WEB adds "Kalendar" as the fifth.
  it("gives a teacher exactly five places, in order, and no action among them", () => {
    expect(navFor("teacher")).toEqual([
      { href: "/nastavnik/moji-kolegiji", label: "Moji kolegiji" },
      { href: "/nastavnik/brz-put", label: "Brz put" },
      { href: "/nastavnik/radovi-uz-mentora", label: "Radovi uz mentora" },
      { href: "/nastavnik/zbirni-pregled", label: "Zbirni pregled" },
      { href: "/nastavnik/kalendar", label: "Kalendar" },
    ]);
    expect(navFor("teacher").some((item) => item.href === "/nastavnik/zadatak/novi")).toBe(false);
  });

  // DIZ-IZBORNIK-ULAZI: the workspace says what it does; the coding places sit together under "Kodiranje" in "Ostalo".
  it("names the workspace place Nastavi pisati and puts the coding places under Kodiranje in Ostalo", () => {
    const student = navFor("student");
    expect(student).toContainEqual({ href: "/student/nastavi-pisati", label: "Nastavi pisati" });
    const coding = student.filter((item) => item.section === "Kodiranje");
    expect(coding.map((item) => item.href)).toEqual(["/student/gradivo-za-kodiranje", "/student/izvoz-kodiranja"]);
    expect(coding.every((item) => item.group === "more")).toBe(true);
    const at = student.findIndex((item) => item.section === "Kodiranje");
    expect(student[at + 1]?.section).toBe("Kodiranje");
  });

  it("gives a student, from DAN-309 (B2), her works right after her courses", () => {
    const student = navFor("student").map((item) => item.href);
    expect(student.slice(0, 4)).toEqual(["/student/moji-zadaci", "/student/moj-tjedan", "/student/moji-kolegiji", "/student/moji-radovi"]);
    expect(student).toContain("/student/nastavi-pisati");
    expect(student).toContain("/student/upis-u-kolegij");
  });

  // Daniel 3. 12.: only final-year students (undergraduate or graduate) ask for a mentor.
  it("shows the mentorship request as a main place only when the student may ask for a mentor", () => {
    expect(navFor("student").some((item) => item.href === "/student/zahtjev-za-mentorstvo")).toBe(false);
    const open = navFor("student", undefined, { mentorship: true });
    expect(open.map((item) => item.href).slice(0, 6)).toEqual(["/student/moji-zadaci", "/student/moj-tjedan", "/student/moji-kolegiji", "/student/moji-radovi", "/student/nastavi-pisati", "/student/zahtjev-za-mentorstvo"]);
    expect(open.find((item) => item.href === "/student/zahtjev-za-mentorstvo")).toMatchObject({ label: "Zahtjev za mentorstvo" });
    expect(open.find((item) => item.href === "/student/zahtjev-za-mentorstvo")?.group).toBeUndefined();
    expect(navFor("teacher", undefined, { mentorship: true }).some((item) => item.href === "/student/zahtjev-za-mentorstvo")).toBe(false);
  });

  // Daniel 3. 12.: enrolment mostly comes from ISVU, so the code form is folded into "Ostalo".
  it("keeps the student's enrolment by code in Ostalo", () => {
    expect(navFor("student")).toContainEqual({ href: "/student/upis-u-kolegij", label: "Upis u kolegij", group: "more" });
  });

  // F4-V18-22-R01: screens that had no entry and were reached only by typing the path.
  it("gives a student the questionnaires, the coding material and export, and the practice journal", () => {
    const student = navFor("student").map((item) => item.href);
    for (const href of ["/student/upitnici", "/student/gradivo-za-kodiranje", "/student/izvoz-kodiranja", "/student/dnevnik-prakse"]) expect(student).toContain(href);
  });

  // WEB-LEKTA-ALATI: the reading tools are reachable from the student's navigation (review thread), and only there.
  it("gives a student Lekta's tools in Ostalo and nobody else", () => {
    expect(navFor("student")).toContainEqual({ href: "/student/lektini-alati", label: "Lektini alati", group: "more" });
    expect(navFor("teacher").concat(navFor("admin")).some((item) => item.href === "/student/lektini-alati")).toBe(false);
  });

  // Daniel 4. 12.: the deadlines export of the home is also a place of its own in "Ostalo".
  it("gives a student the deadlines export in Ostalo and nobody else", () => {
    expect(navFor("student")).toContainEqual({ href: "/student/rokovi-u-kalendar", label: "Rokovi u kalendar", group: "more" });
    // Daniel 5. 12.: the first-visit guide once more, from "Ostalo".
    expect(navFor("student")).toContainEqual({ href: "/student/moji-zadaci?vodic=1", label: "Ponovi vodič kroz Ducturu", group: "more" });
    expect(navFor("teacher").concat(navFor("admin")).some((item) => item.href === "/student/rokovi-u-kalendar")).toBe(false);
  });

  it("gives the administrator the ISVU connection and nobody else", () => {
    expect(navFor("admin")).toContainEqual({ href: "/ustanova/isvu", label: "Povezivanje s ISVU-om (probni izvor)" });
    expect(navFor("student").concat(navFor("teacher")).some((item) => item.href === "/ustanova/isvu")).toBe(false);
  });

  // NF-O-STRANICE-PRAVA: the faculty's pages that left the operator's; no old /operater address is an item.
  it("gives the administrator the log of actions, the problem reports and the institution's mark, and nobody else", () => {
    const moved = ["/ustanova/dnevnik-radnji", "/ustanova/prijave-problema", "/ustanova/znak-ustanove"];
    expect(navFor("admin").filter((item) => moved.includes(item.href)).map((item) => item.href)).toEqual(moved);
    expect(navFor("student").concat(navFor("teacher")).some((item) => moved.includes(item.href))).toBe(false);
    const old = ["/operater/dnevnik-radnji", "/operater/prijave-problema", "/operater/znak-ustanove"];
    expect([...navFor("admin"), ...navFor("teacher"), ...navFor("student"), ...navFor("operator")].some((item) => old.includes(item.href))).toBe(false);
  });

  // QA-ADMIN-VIDI-OPERATER (10. 12.), narrowed by ARH-B2 (Daniel 21. 12.): the unfiltered bar lists the operator's places in Ostalo,
  // the app then keeps those the account may open (packages/app/src/routes.test.ts); a teacher and a student have none.
  it("gives the administrator the operator's places in Ostalo, and no teacher or student", () => {
    expect(navFor("admin").filter((item) => item.href.startsWith("/operater/"))).toEqual(navFor("operator").map((item) => ({ ...item, group: "more" })));
    expect(navFor("teacher").concat(navFor("student")).some((item) => item.href.startsWith("/operater"))).toBe(false);
  });

  // Figma 7. 12.: the operator has a bar of its own; the faculty's pages are not on it. MI-ALATI-WEB adds the tools, MI-POSTAVKE the settings, MI-UPUTE the guide, DIZ-INFRA the board of the servers' load.
  it("gives the operator its own flat bar of twelve places, none of them a faculty page", () => {
    expect(navFor("operator")).toEqual([
      { href: "/operater/mjerila-pilota", label: "Mjerila pilota" },
      { href: "/operater/dogadaji", label: "Događaji sustava" },
      { href: "/operater/dnevnik-operatera", label: "Dnevnik radnji operatera" },
      { href: "/operater/sigurnosni-kljuc", label: "Sigurnosni ključ" },
      { href: "/operater/stanje-sustava", label: "Stanje sustava" },
      { href: "/operater/infrastruktura", label: "Infrastruktura" },
      { href: "/operater/aktivne-sesije", label: "Aktivne sesije" },
      { href: "/operater/alati", label: "Alati" },
      { href: "/operater/postavke", label: "Postavke" },
      { href: "/operater/lektin-popravak", label: "Lektin popravak" },
      { href: "/operater/pravni-dodaci", label: "Pravni dodaci" },
      { href: "/operater/upute", label: "Upute" },
    ]);
    expect(navFor("operator").some((item) => item.group !== undefined || item.href.startsWith("/ustanova/"))).toBe(false);
  });

  it("gives no item without a role", () => {
    expect(navFor(null)).toEqual([]);
  });

  // Figma 7. 12.: the administrator's bar is flat, the faculty's places are plain items; only the log, the reports and the mark
  // (and the operator's places the account may open, ARH-B2) stay in Ostalo.
  it("gives an administrator a flat bar: the overview, users, courses, rules and the faculty's places", () => {
    expect(navFor("admin")).toEqual([
      { href: "/ustanova/pregled", label: "Pregled ustanove" },
      { href: "/ustanova/korisnici", label: "Korisnici" },
      { href: "/ustanova/kolegiji", label: "Kolegiji" },
      { href: "/ustanova/pravila-fakulteta", label: "Pravila fakulteta" },
      { href: "/ustanova/cuvanje-podataka", label: "Čuvanje podataka" },
      { href: "/ustanova/izvoz-podataka", label: "Izvoz podataka studenta" },
      { href: "/ustanova/isvu", label: "Povezivanje s ISVU-om (probni izvor)" },
      { href: "/ustanova/postavke-fakulteta", label: "Postavke fakulteta" },
      { href: "/ustanova/predlozak-etapa", label: "Predložak etapa" },
      { href: "/ustanova/pragovi-podrijetla", label: "Pragovi po vrsti podrijetla" },
      { href: "/ustanova/predlozak-rada", label: "Predložak rada" },
      { href: "/ustanova/zavrsni-radovi", label: "Završni i diplomski radovi" },
      { href: "/ustanova/dnevnik-radnji", label: "Dnevnik radnji", group: "more" },
      { href: "/ustanova/radnje-operatera", label: "Radnje operatera", group: "more" },
      { href: "/ustanova/prijave-problema", label: "Prijave problema", group: "more" },
      { href: "/ustanova/znak-ustanove", label: "Znak ustanove", group: "more" },
      { href: "/operater/mjerila-pilota", label: "Mjerila pilota", group: "more" },
      { href: "/operater/dogadaji", label: "Događaji sustava", group: "more" },
      { href: "/operater/dnevnik-operatera", label: "Dnevnik radnji operatera", group: "more" },
      { href: "/operater/sigurnosni-kljuc", label: "Sigurnosni ključ", group: "more" },
      { href: "/operater/stanje-sustava", label: "Stanje sustava", group: "more" },
      { href: "/operater/infrastruktura", label: "Infrastruktura", group: "more" },
      { href: "/operater/aktivne-sesije", label: "Aktivne sesije", group: "more" },
      { href: "/operater/alati", label: "Alati", group: "more" },
      { href: "/operater/postavke", label: "Postavke", group: "more" },
      { href: "/operater/lektin-popravak", label: "Lektin popravak", group: "more" },
      { href: "/operater/pravni-dodaci", label: "Pravni dodaci", group: "more" },
      { href: "/operater/upute", label: "Upute", group: "more" },
    ]);
    expect(navFor("teacher").concat(navFor("student")).some((item) => item.href.startsWith("/ustanova/"))).toBe(false);
  });
});

// DAN-431 (Z-10): "Prijavi problem" goes with the signed-in person, not with
// which sign-out the account place holds (the workspace brings LocalLogout).
describe("offersProblemReport", () => {
  it("offers it to a signed-in person also where the page brings its own account control", () => {
    expect(accountPlace("scope-a", true)).toBe("own");
    expect(offersProblemReport("scope-a")).toBe(true);
    expect(accountPlace("scope-a", false)).toBe("signOut");
    expect(offersProblemReport("scope-a")).toBe(true);
  });

  it("never offers it without a signed-in person", () => {
    expect(offersProblemReport(null)).toBe(false);
  });
});

// #2028 c.6993786629 §1: the app is served under /aplikacija and /aplikacija.
describe("appHref", () => {
  it("puts every path of the app under its base, the home under base/", () => {
    expect(appHref("/aplikacija", "/student/moji-zadaci")).toBe("/aplikacija/student/moji-zadaci");
    expect(appHref("/aplikacija", "/ustanova/korisnici")).toBe("/aplikacija/ustanova/korisnici");
    expect(appHref("/aplikacija", "/")).toBe("/aplikacija/");
  });

  it("leaves the path alone without a base", () => {
    expect(appHref("", "/nastavnik/moji-kolegiji")).toBe("/nastavnik/moji-kolegiji");
    expect(appHref("", "/")).toBe("/");
  });
});
