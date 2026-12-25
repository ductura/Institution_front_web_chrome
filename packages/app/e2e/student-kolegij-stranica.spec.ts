// KOL-WEB-STRANICA (nacrt-kolegij, Daniel 6. 12.): a course of "Moji kolegiji" opens its own page over
// student.course.get: the header, the student's tasks, how the course is passed and the links; a course that is not
// the caller's has one answer and the way back. Invented people, courses and ids.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const OTHER = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d62";
const T1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d71";
const T2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d72";
const NAME = "Uvod u oglednu povijest";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
}

const task = (assignmentId: string, title: string, workState: string) => ({
  assignmentId, title, courseId: COURSE, courseName: NAME, opensAt: "2026-10-01T08:00:00.000Z",
  dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), workState,
});

const full = {
  course: {
    courseId: COURSE, name: NAME, academicYear: "2026/2027", ects: 5.5, semester: "winter", status: "mandatory",
    holder: "Ogledna Nastavnica", hours: [{ form: "P", hours: 30 }, { form: "S", hours: 15 }],
    links: { syllabus: null, merlin: "https://merlin.example.invalid/kolegij", studomat: null, examTerms: null },
    source: "isvu_public", retrievedAt: "2026-10-01T08:00:00.000Z",
  },
  assignments: [task(T1, "Ogledni esej", "in_progress"), task(T2, "Ogledni sažetak", "submitted")],
  passingRules: {
    elements: [
      { name: "Prvi kolokvij", points: 30, sharePercent: null, threshold: { value: 15, unit: "points" }, week: 7, date: "2026-11-13" },
      { name: "Esej", points: 20, sharePercent: null, threshold: null, week: null, date: null },
    ],
    passThreshold: { value: 50, unit: "percent" },
    signatureCondition: "Predan esej.", examCondition: null, partialValidity: null,
    gradeScale: [{ grade: "5", minPoints: 44 }, { grade: "2", minPoints: 25 }],
    enteredByRole: "holder", enteredAt: "2026-10-03T08:00:00.000Z",
  },
};

async function session(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/enrollments", (route) => route.fulfill({
    json: { enrollments: [{ courseId: COURSE, courseName: NAME, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" }] },
  }));
  await page.route(`**/api/v1/student/courses/${COURSE}`, (route) => route.fulfill({ json: full }));
  await page.route(`**/api/v1/student/courses/${OTHER}`, (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill({ json: { kinds: [] } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
}

test("Stranica kolegija: the list opens the course page with its header, tasks, rules and links", async ({ page }) => {
  await session(page);
  await page.goto("/aplikacija/student/moji-kolegiji");
  await page.getByRole("link", { name: `Otvori kolegij: ${NAME}` }).click();
  await expect(page).toHaveURL(new RegExp(`/aplikacija/student/moji-kolegiji/${COURSE}$`));
  await expect(page.getByRole("heading", { level: 1, name: NAME })).toBeVisible();
  await expect(page.getByText("Zimski semestar, 2026./27.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Osnovni podaci" }).getByText("5,5", { exact: true })).toBeVisible();
  for (const s of ["Zimski semestar", "5,5", "Obvezni", "Ogledna Nastavnica", "Predano 1 od 2", "50 % za prolaz", "Predan esej."]) {
    await expect(page.getByText(s, { exact: false }).first()).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Nastavi pisati: Ogledni esej" })).toBeVisible();
  // The index beside the content leads to a section and moves the focus there.
  await page.getByRole("navigation", { name: NAME }).getByRole("link", { name: "Kako se polaže" }).press("Enter");
  await expect(page.locator("#kolegij-polaganje")).toBeInViewport();
  await expect(page.getByRole("link", { name: "Merlin" })).toHaveAttribute("href", "https://merlin.example.invalid/kolegij");
  await axe(page);
});

// The elements are the shared table; on a phone its rows fold and stay in the page's width.
test("Stranica kolegija: on a phone the table of elements stays within the page and the page passes axe", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await session(page);
  await page.goto(`/aplikacija/student/moji-kolegiji/${COURSE}`);
  const elements = page.getByRole("table", { name: "Elementi provjere" });
  await expect(elements).toBeVisible();
  await expect(elements.getByRole("rowheader")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await axe(page);
});

test("Stranica kolegija: a course that is not the caller's has one answer and the way back", async ({ page }) => {
  await session(page);
  await page.goto(`/aplikacija/student/moji-kolegiji/${OTHER}`);
  await expect(page.getByText("Ovaj kolegij nije na Vašem popisu.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Moji kolegiji/ }).first()).toHaveAttribute("href", "/aplikacija/student/moji-kolegiji");
  await axe(page);
});
