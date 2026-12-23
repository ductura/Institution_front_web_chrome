// FAK-20: with "Prikaz A4 s naslovnicom" the title page of the work follows the faculty's template and is already filled in.
// Invented assignment, invented people, invented server.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e73";

test("FAK-20: the title page is laid out by the faculty's template with the data of the assignment", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "1"));
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d73", name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni rad o riječnim lukama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } }));
  await page.route(`**/api/v1/student/assignments/${ID}/format-rules`, (route) => route.fulfill({ json: {
    wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: "Times New Roman", size: 12, spacing: 1.5,
    facultyRules: { profileId: "fpzg-politologija-diplomski", packageVersion: "1.0.0", citationStyle: null, titlePageTemplateId: "fpzg-graduate", declarationId: null, rules: [] },
  } }));
  await page.route(`**/api/v1/student/assignments/${ID}/title-page`, (route) => route.fulfill({ json: {
    titlePageValues: { university: "Ogledno sveučilište", faculty: "Ogledni fakultet", workType: "master_thesis", mentor: "Ogledna Mentorica", author: "Ogledni Student", place: null, year: 2099 },
    titlePageRequired: true,
  } }));
  await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);

  const cover = page.locator("[data-faculty-cover]");
  await expect(cover).toBeVisible();
  const lines = await cover.locator("[data-role]").allTextContents();
  expect(lines.slice(0, 2)).toEqual(["Sveučilište u Zagrebu", "Fakultet političkih znanosti"]);
  expect(lines).toEqual(expect.arrayContaining(["DIPLOMSKI RAD", "Mentor: Ogledna Mentorica", "Ogledni Student", "2099."]));
  await expect(cover).toContainText("Još nedostaje: studij, mjesto.");
  const results = await new AxeBuilder({ page }).include("[data-paged-cover]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});
