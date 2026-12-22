// WEB-STUDENT-KOLEGIJI: "Moji kolegiji" and the home also list the courses the student is enrolled in
// (student.enrollments.get) that have no task yet, once each, with the no-task message; when that read fails the
// pages stay as they were, from the tasks alone. Invented people, courses and ids.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE_A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d71";
const COURSE_B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d72";
const TASK = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e571";
const NO_TASK = "U ovom kolegiju zasad nema zadatka.";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

const enrolment = (courseId: string, courseName: string) =>
  ({ courseId, courseName, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" });

async function session(page: Page, courses: unknown[], enrollments: "fail" | unknown[]) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/enrollments", (route) => enrollments === "fail"
    ? route.fulfill({ status: 503, json: { error: "unavailable" } })
    : route.fulfill({ json: { enrollments } }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
}

const withTask = { id: COURSE_A, name: "Ogledni kolegij sa zadatkom", assignments: [
  { id: TASK, title: "Ogledni esej", dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), noticeFirst: false },
] };

test("Moji kolegiji: an enrolled course without a task is listed once with the no-task message", async ({ page }) => {
  await session(page, [withTask], [enrolment(COURSE_A, withTask.name), enrolment(COURSE_B, "Ogledni kolegij bez zadatka")]);
  await page.goto("/aplikacija/student/moji-kolegiji");
  const added = page.locator(`section[aria-labelledby="kolegij-${COURSE_B}"]`);
  await expect(added.getByRole("heading", { name: "Ogledni kolegij bez zadatka" })).toBeVisible();
  await expect(added.getByText(NO_TASK)).toBeVisible();
  // The course the tasks already have is one section, not two.
  await expect(page.locator(`section[aria-labelledby="kolegij-${COURSE_A}"]`)).toHaveCount(1);
  await expect(page.locator(`section[aria-labelledby="kolegij-${COURSE_A}"]`).getByRole("heading", { name: withTask.name })).toBeVisible();
  // Daniel 6. 12.: the page lists only the courses; no task row and no link that opens a work.
  await expect(page.locator("li[data-row-kind]")).toHaveCount(0);
  await expect(page.locator('a[href*="/student/radni-prostor/"]')).toHaveCount(0);
  await axe(page);
});

test("Moji kolegiji: a student with only an enrolled course (no task at all) sees it, not the empty state", async ({ page }) => {
  await session(page, [], [enrolment(COURSE_B, "Ogledni kolegij bez zadatka")]);
  await page.goto("/aplikacija/student/moji-kolegiji");
  await expect(page.locator(`section[aria-labelledby="kolegij-${COURSE_B}"]`).getByRole("heading", { name: "Ogledni kolegij bez zadatka" })).toBeVisible();
  await expect(page.getByText(NO_TASK)).toBeVisible();
  await axe(page);
});

test("Moji kolegiji: a failing enrolments read leaves the page as before, from the tasks alone", async ({ page }) => {
  await session(page, [withTask], "fail");
  await page.goto("/aplikacija/student/moji-kolegiji");
  const course = page.locator(`section[aria-labelledby="kolegij-${COURSE_A}"]`);
  await expect(course).toHaveCount(1);
  await expect(course.getByRole("heading", { name: withTask.name })).toBeVisible();
  // The course summary still names the course's next deadline.
  await expect(course.getByText("Ogledni esej", { exact: true })).toBeVisible();
  await expect(page.getByText(NO_TASK)).toHaveCount(0);
  await expect(page.getByText("Pokušaj ponovno")).toHaveCount(0);
  await axe(page);
});

test("Početna: an enrolled course without a task shows instead of the empty welcome", async ({ page }) => {
  await session(page, [], [enrolment(COURSE_B, "Ogledni kolegij bez zadatka")]);
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page.getByRole("heading", { name: "Ogledni kolegij bez zadatka" })).toBeVisible();
  await expect(page.getByText(NO_TASK)).toBeVisible();
  await axe(page);
});
