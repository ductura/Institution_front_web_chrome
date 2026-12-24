// FAK-20, FAK-21: the title page follows the faculty's template and is already filled in. A work opens without it
// (owner, 24 Dec 2026); it stands in the menu Prikaz as "Prikaz A4 s naslovnicom", and a choice once made is kept.
// Invented assignment, invented people, invented server.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e73";

// Each faculty has its own page: what stands on top, how the kind of work is written and what the last line says.
const FACULTIES = [
  { unit: "fpzg", profile: "fpzg-politologija-diplomski", template: "fpzg-graduate", last: "Zagreb, prosinac 2099." },
  { unit: "mef", profile: "mef-diplomski", template: "mef-graduate", last: "Zagreb, 2099." },
  { unit: "pfri", profile: "pfri-diplomski", template: "pfri-graduate", last: "Rijeka, prosinac 2099." },
  { unit: "mefst", profile: "mefst-diplomski", template: "mefst-graduate", last: "Split, prosinac 2099." },
  { unit: "ffos", profile: "ffos-diplomski", template: "ffos-graduate", last: "Osijek, 2099." },
] as const;

/** What "Prikaz A4 s naslovnicom" keeps in this browser. */
const withTitlePage = (page: Page) => page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "1"));

async function openWork(page: Page, { profile, template }: { profile: string; template: string }) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d73", name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni rad o riječnim lukama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } }));
  await page.route(`**/api/v1/student/assignments/${ID}/format-rules/v3`, (route) => route.fulfill({ json: {
    wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: "Times New Roman", size: 12, spacing: 1.5,
    facultyRules: { profileId: profile, packageVersion: "1.0.0", citationStyle: null, titlePageTemplateId: template, declarationId: null, rules: [] },
  } }));
  await page.route(`**/api/v1/student/assignments/${ID}/title-page`, (route) => route.fulfill({ json: {
    titlePageValues: { university: "Ogledno sveučilište", faculty: "Ogledni fakultet", workType: "master_thesis", mentor: "Ogledna Mentorica", author: "Ogledni Student", place: null, year: 2099 },
    titlePageRequired: true,
  } }));
  await page.route(`**/api/v1/student/assignments/${ID}/notice`, (route) => route.fulfill({ json: {
    assignmentId: ID, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION, title: "Ogledni rad o riječnim lukama", instructions: "Opišite ogledne luke.",
    workType: "master_thesis", opensAt: "2025-11-02T08:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "prohibited", aiPurposes: [],
    evidenceProfile: "basic", wordMin: null, wordMax: null, readAt: null, acknowledgedAt: "2025-11-03T09:20:00.000Z",
  } }));
  await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const { unit, last, ...faculty } of FACULTIES) test(`FAK-20: the title page of ${unit} follows its own template with the data of the assignment`, async ({ page }) => {
  await withTitlePage(page);
  await openWork(page, faculty);
  const cover = page.locator("[data-faculty-cover]");
  await expect(cover).toBeVisible();
  const lines = await cover.locator("[data-role]").allTextContents();
  expect(lines.join("\n").toLowerCase()).toContain("ogledni rad o riječnim lukama");
  expect(lines).toContain("Ogledni Student");
  expect(lines.at(-1)).toBe(last);
  if (unit !== "fpzg") expect(lines.join(" ")).not.toMatch(/političkih znanosti/iu);
  // The sheet is only the title page: the data are edited in the panel "Rad", not on the paper.
  await expect(page.locator("[data-paged-cover]").getByRole("button")).toHaveCount(0);
  await expect(page.locator("[data-paged-cover]")).not.toContainText("Podaci za naslovnicu");
  const results = await new AxeBuilder({ page }).include("[data-paged-cover]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

for (const { unit, last, ...faculty } of FACULTIES.slice(1, 3)) test(`FAK-21: a phone shows the same title page of ${unit}, in a size that can be read`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await withTitlePage(page);
  await openWork(page, faculty);
  const cover = page.locator("[data-faculty-cover]");
  await expect(cover).toBeVisible();
  const lines = cover.locator("[data-role]");
  await expect(lines.last()).toHaveText(last);
  await expect(cover).toContainText("Ogledni Student");
  const sizes = await lines.evaluateAll((all) => all.map((line) => parseFloat(getComputedStyle(line).fontSize)));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14);
  // The title page stands on the axis of the sheet and the work goes on below it.
  const [sheet, box] = await Promise.all([page.locator("main > .sheet").boundingBox(), cover.locator("[data-role]").last().boundingBox()]);
  expect(Math.abs(box!.x + box!.width / 2 - (sheet!.x + sheet!.width / 2))).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).include("[data-paged-cover]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

for (const width of [1440, 390]) test(`after the title page the work goes straight to the contents at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await withTitlePage(page);
  await openWork(page, FACULTIES[2]!);
  await expect(page.locator("[data-faculty-cover]")).toBeVisible();
  const sheet = page.locator("main > .sheet");
  // The header of the plain sheet (kind, title, faculty, course) repeats the title page; only a screen reader keeps the title.
  await expect(sheet.getByText("Ogledni kolegij", { exact: true }).filter({ visible: true })).toHaveCount(0);
  const title = await sheet.locator(":scope > h1").boundingBox();
  expect(title!.height).toBeLessThanOrEqual(1);
  await expect(sheet.locator(":scope > h1")).toHaveAccessibleName("Ogledni rad o riječnim lukama");
  const [cover, contents] = await Promise.all([page.locator("[data-paged-cover]").boundingBox(), page.locator("[data-sheet-toc]").boundingBox()]);
  expect(contents!.y - (cover!.y + cover!.height)).toBeLessThan(width === 390 ? 60 : 40);
  // Every line of the contents starts at the left, "Literatura" too, which has no page number to push it there.
  const starts = await page.locator("[data-sheet-toc] button").filter({ hasText: /Uvod|Literatura/u }).evaluateAll((all) => all.map((line) => line.firstElementChild!.getBoundingClientRect().left - line.getBoundingClientRect().left));
  expect(Math.max(...starts)).toBeLessThan(40);
  // The save mark of the header says a send that was not received; the paper holds the work only.
  await expect(sheet.getByRole("button", { name: "Izvezi tekst" })).toHaveCount(0);
  await expect(page.locator('[data-save="err"], [data-save-dot="err"]').first()).toBeAttached();
});

for (const width of [1440, 390]) test(`a work opens without the title page, which the menu Prikaz adds and keeps, at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await openWork(page, FACULTIES[1]);
  const sheet = page.locator("main > .sheet");
  const cover = page.locator("[data-faculty-cover]");
  await expect(sheet).toHaveAttribute("data-pages", "paper");
  await expect(cover).toHaveCount(0);
  await expect(page.locator("[data-paged-cover] > *")).toHaveCount(0);
  await expect(sheet.getByRole("heading", { level: 1, name: "Ogledni rad o riječnim lukama" })).toBeVisible();

  const choose = async (name: RegExp) => {
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name }).click();
  };
  await choose(/Prikaz A4 s naslovnicom/u);
  await expect(cover).toBeVisible();
  await page.reload();
  await expect(cover).toBeVisible();
  // One piece and back to pages: again without the title page.
  await choose(/List podijeljen na stranice/u);
  await expect(sheet).not.toHaveAttribute("data-pages");
  await choose(/List podijeljen na stranice/u);
  await expect(sheet).toHaveAttribute("data-pages", "paper");
  await expect(cover).toHaveCount(0);
});

for (const [choice, name] of [["0", "one piece"], ["2", "the plain sheet"]] as const) test(`FAK-21: the person's own choice of ${name} stays`, async ({ page }) => {
  await page.addInitScript((value) => localStorage.setItem("ductura:editor:paged", value), choice);
  await openWork(page, FACULTIES[1]);
  if (choice === "2") await expect(page.locator("main > .sheet")).toHaveAttribute("data-pages", "paper");
  await expect(page.getByRole("region", { name: "Naslovnica" })).toHaveCount(0);
});
