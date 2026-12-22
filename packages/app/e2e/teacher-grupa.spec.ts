// FUN-GRUPA-WEB: the teacher's page of one group, over the roster route (teacher.course-students.get).
// Counts of submitted and not submitted works, names of those who have not submitted, no suppression
// threshold, a student without a group in no group, an unknown group said as such, a failed read said as
// "unavailable". Keyboard from the roster's link; axe at 390 and 1280 px in the dark and the light theme.
// The institution server is faked per test (page.route); invented people and courses only.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const K1 = "7d1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "7d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const A2 = "7d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c12";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const COURSE = {
  id: K1, name: "Ogledni kolegij grupa", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [
    { id: A1, title: "Ogledni seminar", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2099-11-04T22:59:00.000Z", currentVersion: 1, enrolledStudents: 4 },
    { id: A2, title: "Ogledni esej", workType: "essay", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2099-06-30T21:59:00.000Z", currentVersion: 1, enrolledStudents: 4 },
  ],
};
type State = "submitted" | "in_progress" | "not_started";
const PEOPLE: { id: string; given: string; family: string; group: string | null; a1: State; a2: State }[] = [
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21", given: "Ana", family: "Šarić", group: "Grupa 2", a1: "submitted", a2: "submitted" },
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22", given: "Iva", family: "Horvat", group: "Grupa 2", a1: "in_progress", a2: "not_started" },
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c23", given: "Luka", family: "Babić", group: "Grupa 2", a1: "not_started", a2: "submitted" },
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c24", given: "Mate", family: "Zorić", group: "Grupa 3/B", a1: "not_started", a2: "not_started" },
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c26", given: "Pero", family: "Postotak", group: "Grupa 50%", a1: "submitted", a2: "not_started" },
  { id: "7d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c25", given: "Tin", family: "Bezgrupić", group: null, a1: "not_started", a2: "not_started" },
];

async function teacher(page: Page, { roster = "ok" as "ok" | "fail" } = {}) {
  await page.route("**/api/v1/teacher/assignments/**", (route) => route.fulfill(json({ code: "not_found" }, 404)));
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [COURSE] })));
  await page.route(`**/api/v1/teacher/courses/${K1}/students`, (route) => roster === "fail"
    ? route.fulfill(json({ code: "unavailable" }, 500))
    : route.fulfill(json({ students: PEOPLE.map((p) => ({
      studentId: p.id, givenName: p.given, familyName: p.family, groupName: p.group,
      assignments: [[A1, p.a1], [A2, p.a2]].map(([assignmentId, workState]) => ({
        assignmentId, documentId: workState === "not_started" ? null : `izmisljeni-${p.given.toLowerCase()}`, workState,
      })),
    })) })));
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("the roster links to the chosen group's overview, with exact numbers and names", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata`);
  await expect(page.getByTestId("n04-group-overview")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Prikaz" }).selectOption("Grupa 2");
  const link = page.getByTestId("n04-group-overview");
  await link.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Grupa 2" })).toBeVisible();
  await expect(page.getByTestId("grupa-student").locator(".title")).toHaveText(["Luka Babić", "Iva Horvat", "Ana Šarić"]);
  const counts = page.getByTestId("grupa-zadatak");
  await expect(counts).toHaveCount(2);
  await expect(counts.nth(0)).toContainText("Ogledni seminar");
  await expect(counts.nth(0)).toContainText("Predano: 1. Nepredano: 2.");
  await expect(counts.nth(1)).toContainText("Predano: 2. Nepredano: 1.");
  const missing = page.getByTestId("grupa-nepredano");
  await expect(missing.nth(0)).toContainText("Luka Babić, Iva Horvat");
  await expect(missing.nth(1)).toContainText("Iva Horvat");
  await expect(page.getByTestId("grupa-student").filter({ hasText: "Luka Babić" })).toContainText("Ogledni seminar: Nije započeto");
  await expect(page.getByTestId("grupa-student").filter({ hasText: "Iva Horvat" })).toContainText("Ogledni seminar: U tijeku");
  // Other groups and the student without a group are in no overview.
  await expect(page.getByText("Zorić")).toHaveCount(0);
  await expect(page.getByText("Bezgrupić")).toHaveCount(0);
});

test("a group of one student shows its exact numbers: no suppression threshold", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/grupe/${encodeURIComponent("Grupa 3/B")}`);
  await expect(page.getByTestId("grupa-zadatak").nth(0)).toContainText("Predano: 0. Nepredano: 1.");
  await expect(page.getByTestId("grupa-nepredano").nth(0)).toContainText("Mate Zorić");
});

test("a group name with a percent sign opens its own overview", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata`);
  await page.getByRole("combobox", { name: "Prikaz" }).selectOption("Grupa 50%");
  await page.getByTestId("n04-group-overview").click();
  await expect(page.getByRole("heading", { level: 1, name: "Grupa 50%" })).toBeVisible();
  await expect(page.getByTestId("grupa-student").locator(".title")).toHaveText(["Pero Postotak"]);
});

test("an unknown group is said as not found, not as an empty list", async ({ page }) => {
  await teacher(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/grupe/Nepostojeca`);
  await expect(page.getByRole("heading", { name: "Grupa nije pronađena" })).toBeVisible();
  await expect(page.getByTestId("grupa-student")).toHaveCount(0);
});

test("a failed read says unavailable with a retry button", async ({ page }) => {
  await teacher(page, { roster: "fail" });
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/grupe/${encodeURIComponent("Grupa 2")}`);
  await expect(page.getByText("Pregled grupe trenutačno nije dostupan")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
  await expect(page.getByTestId("grupa-nema")).toHaveCount(0);
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`axe: group overview, ${width} px, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await teacher(page);
      await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}/grupe/${encodeURIComponent("Grupa 2")}`);
      await page.locator("html").evaluate((html, value) => html.setAttribute("data-theme", value), theme);
      await expect(page.getByTestId("grupa-student")).toHaveCount(3);
      // Measure the settled theme after the staggered card entrance, including its opacity transition.
      await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => undefined))));
      expect(await axe(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
}
