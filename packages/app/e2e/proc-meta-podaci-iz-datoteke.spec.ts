// PROC-META-WEB (PROC-META-SRV, Ustav v1.13 t. 1): under each version brought in from a file, the collapsible "Podaci iz datoteke"
// with the file's own technical facts and the fixed note. The student sees it before sending a version, the teacher after.
// Opened at 1440, 1250, 1050 and 400 px, in both themes, without horizontal scroll and with axe. Every person, text and
// identifier here is invented; the server is faked per test.
import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { openWorkFolds } from "./fixtures/folds";
import { me } from "./fixtures/me";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const WORK = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e701";
const ASSIGNMENT = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e702";
const STAGE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e703";
const V_SENT = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e711";
const V_KEPT = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e712";
const NOTE = "Ove podatke navodi sama datoteka. Mogu biti netočni ili izmijenjeni i nisu dokaz autorstva.";
const FACTS = {
  [V_SENT]: { createdAt: "2026-11-02T08:15Z", modifiedAt: "2026-11-20T20:03Z", editingMinutes: 134, revisionCount: 7,
    application: "Microsoft Word", applicationVersion: "16.0000", trackedChangeCount: 3, rsidCount: 3 },
  [V_KEPT]: { createdAt: "2026-10-30T09:12", modifiedAt: null, editingMinutes: 1563, revisionCount: 12,
    application: "other", applicationVersion: null, trackedChangeCount: 0, rsidCount: null },
} as const;
const VERSIONS = [
  { versionId: V_KEPT, milestoneId: STAGE, source: "import", evidenceKind: "imported", fileFormat: "odt", rawByteLength: 900,
    confirmedMinute: "2026-12-08T10:15:00.000Z", sharedMinute: null },
  { versionId: V_SENT, milestoneId: STAGE, source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 900,
    confirmedMinute: "2026-12-07T09:00:00.000Z", sharedMinute: "2026-12-07T09:10:00.000Z" },
];

type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;

/** Answers only what these two pages read; `asked` lists every file-facts request, so "never before opened" can be shown. */
async function serve(page: Page, role: "student" | "teacher") {
  const asked: string[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: role === "student"
      ? me({ roles: [role], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } })
      : { ...teacherProfile, roles: ["teacher"] },
  }));
  await page.route(`**/api/v1/works/${WORK}/milestone-versions`, (route) => route.fulfill({
    json: { versions: role === "student" ? VERSIONS : VERSIONS.filter((v) => v.sharedMinute !== null) },
  }));
  await page.route(`**/api/v1/works/${WORK}/milestone-versions/*/file-facts`, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2) as keyof typeof FACTS;
    asked.push(id);
    return route.fulfill({ json: { versionId: id, source: "import", statedBy: "file", facts: FACTS[id] } });
  });
  return asked;
}

async function studentPage(page: Page) {
  const asked = await serve(page, "student");
  await page.route("**/api/v1/student/works", (route) => route.fulfill({
    json: { works: [{ workId: WORK, assignmentId: ASSIGNMENT, assignmentTitle: "Ogledni esej", courseId: "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e704",
      courseName: "Ogledni kolegij", academicYear: "2026/2027", dueAt: "2099-12-30T10:00:00.000Z", state: "in_progress", revision: 1,
      submittedAt: null, language: "hr" }] },
  }));
  const COURSE = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e704";
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
      { id: ASSIGNMENT, title: "Ogledni esej", dueAt: "2099-12-30T10:00:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ASSIGNMENT, workState: "in_progress" }] } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route(`**/api/v1/works/${WORK}/milestone-states`, (route) => route.fulfill({
    json: { milestones: [{ id: STAGE, title: "Ogledni nacrt", description: "", dueAt: "2099-12-01T10:00:00.000Z", state: "not_submitted", everSubmitted: false,
      submittedRevisionId: null, submittedAt: null, revisionComment: null, revisionDueAt: null, revisionRequestedAt: null, approvedAt: null, approvalMessage: null }] },
  }));
  await page.goto("/aplikacija/student/moji-radovi");
  return asked;
}

async function check(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

for (const width of [1440, 1250, 1050, 400]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the student opens "Podaci iz datoteke" on a version not yet sent (${width} px, ${colorScheme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 1000 });
      const asked = await studentPage(page);
      await page.getByRole("button", { name: "Datoteke: Ogledni nacrt" }).click();
      const kept = page.getByTestId(`file-facts-${V_KEPT}`);
      await expect(kept).toBeVisible();
      expect(asked).toEqual([]);
      await setTheme(page, colorScheme);
      await kept.locator("summary").click();
      await expect(kept.getByText(NOTE)).toBeVisible();
      await expect(kept.getByText("Datoteka navodi: zadnja izmjena")).toBeVisible();
      await expect(kept.getByText("Datoteka to ne navodi")).toHaveCount(3);
      await expect(kept.getByText("1563 min")).toBeVisible();
      await expect(kept.getByText("Drugi program")).toBeVisible();
      expect(asked).toEqual([V_KEPT]);
      // The section stays apart from "Podrijetlo teksta" and carries no sign of a warning.
      await expect(kept.locator("svg, img, [role=img], [role=alert]")).toHaveCount(0);
      await expect(kept).not.toContainText(/sumnjiv|naglo|upozorenje|%/i);
      await check(page);
      await page.screenshot({ path: `${process.env.PROC_META_SNIMKE ?? info.outputPath("snimke")}-${width}-${colorScheme}.png`, fullPage: true });
    });
  }
}

test("the teacher sees the same section, with the same note and the same facts, on a version that was sent", async ({ page }) => {
  await page.setViewportSize({ width: 1250, height: 1000 });
  const asked = await serve(page, "teacher");
  await page.route(`**/api/v1/works/${WORK}/milestone-states`, (route) => route.fulfill({
    json: { milestones: [{ id: STAGE, title: "Ogledni nacrt", description: "", dueAt: "2099-12-01T10:00:00.000Z", state: "submitted", everSubmitted: true,
      submittedRevisionId: 1, submittedAt: "2026-12-07T09:10:00.000Z", revisionComment: null, revisionDueAt: null, revisionRequestedAt: null, approvedAt: null, approvalMessage: null }] },
  }));
  await page.route(`**/api/v1/works/${WORK}/milestones`, (route) => route.fulfill({
    json: { milestones: [{ id: STAGE, title: "Ogledni nacrt", description: "", dueAt: "2099-12-01T10:00:00.000Z", state: "submitted" }] },
  }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/*", (route) => route.fulfill({ json: {
    documentId: WORK, studentId: "aaaaaaaa-0000-4000-8000-000000000001", studentName: "Ivana Ogledna",
    assignmentId: ASSIGNMENT, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.goto(`/aplikacija/nastavnik/rad/${WORK}`);
  await openWorkFolds(page);
  const sent = page.getByTestId(`file-facts-${V_SENT}`);
  await expect(sent).toBeVisible();
  expect(asked).toEqual([]);
  await sent.locator("summary").click();
  await expect(sent.getByText(NOTE)).toBeVisible();
  await expect(sent.getByText("2. 11. 2026. 09:15")).toBeVisible();
  await expect(sent.getByText("Microsoft Word")).toBeVisible();
  expect(asked).toEqual([V_SENT]);
  await check(page);
});
