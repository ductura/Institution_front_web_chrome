// KOL-WEB-SEMESTAR: "Moji kolegiji" groups the courses by the semester of the enrolment (student.enrollments.get),
// with the count and the ECTS, and stays the flat list when no enrolment has a semester. Invented courses and ids.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const WINTER = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const YEAR = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d82";
const WINTER_2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d83";
const LONG = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d84";
const TASK ="6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e581";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

const enrolment = (courseId: string, courseName: string, semester?: string | null, ects?: number | null) =>
  ({ courseId, courseName, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z", ...(semester === undefined ? {} : { semester }), ...(ects === undefined ? {} : { ects }) });

async function session(page: Page, enrollments: unknown[]) {
  const courses = [{ id: WINTER, name: "Uvod u oglednu povijest medija", assignments: [
    { id: TASK, title: "Esej o oglednom gradu", dueAt: new Date(Date.now() + 3 * 86_400_000).toISOString(), noticeFirst: false },
  ] }];
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/enrollments", (route) => route.fulfill({ json: { enrollments } }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
}

const grouped = [
  enrolment(WINTER, "Uvod u oglednu povijest medija", "winter", 5),
  enrolment(WINTER_2, "Ogledna retorika", "winter", 5),
  enrolment(YEAR, "Ogledni jezik i stil", "full_year", 8),
  // One long word: the title must wrap, not push the page sideways (the mobile run checks the width).
  enrolment(LONG, "Oglednaterminologijakomunikacijskihznanostiidruštvenihmedija", "winter", 5),
];

for (const [name, size] of [["desktop", { width: 1280, height: 900 }], ["mobile", { width: 390, height: 844 }]] as const) {
  test(`Moji kolegiji by semester (${name}): the semester headings with the count and ECTS, the courses under them`, async ({ page }) => {
    await page.setViewportSize(size);
    await session(page, grouped);
    await page.goto("/aplikacija/student/moji-kolegiji");
    const winter = page.locator('[data-semester="winter"]');
    await expect(winter.getByRole("heading", { level: 3, name: /Zimski semestar/ })).toBeVisible();
    await expect(winter.getByText("3 kolegija, 15 ECTS")).toBeVisible();
    await expect(winter.getByRole("button", { name: /Ogledna retorika/ })).toBeVisible();
    const year = page.locator('[data-semester="full_year"]');
    await expect(year.getByRole("heading", { level: 3, name: /Cijela godina/ })).toBeVisible();
    await expect(year.getByRole("button", { name: /Ogledni jezik i stil/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Ljetni semestar/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await axe(page);
  });
}

test("Moji kolegiji without a semester (an older server) stays the flat list", async ({ page }) => {
  await session(page, [enrolment(WINTER, "Uvod u oglednu povijest medija"), enrolment(YEAR, "Ogledni jezik i stil")]);
  await page.goto("/aplikacija/student/moji-kolegiji");
  await expect(page.locator("main li").getByRole("button", { name: /Ogledni jezik i stil/ })).toBeVisible();
  await expect(page.locator("[data-semester]")).toHaveCount(0);
});
