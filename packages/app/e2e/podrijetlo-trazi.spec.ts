// ED-34 (P2-9): "/podrijetlo" (group Rad) in the "/" menu opens the work's provenance page, and the toolbar's
// "Traži" opens the same "Traži i zamijeni" row as Ctrl+F. Invented assignment, invented server.
import { readFileSync } from "node:fs";
import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { expect, test, type Page } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5d";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d3e";
const SCOPE = "c".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function openEditor(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  return editor;
}

test("the toolbar's Traži opens the find row and puts the caret in it", async ({ page }) => {
  await openEditor(page);
  const find = page.getByRole("search", { name: "Traži" });
  await expect(find).toHaveCount(0);
  await clickBarTool(page, "find", /^Traži/u);
  await expect(find).toBeVisible();
  await expect(find.getByRole("searchbox")).toBeFocused();
  // STUD-0 (replaces ED-TRAKA-GORE's tools in the top bar): the tools are their own row above the sheet; the find row
  // stands under that row, across its whole width (the middle column).
  const formatting = (await page.locator("[data-above-sheet]").boundingBox())!;
  const shell = (await page.locator("[data-above-sheet]").locator("xpath=..").boundingBox())!;
  const row = (await page.locator("[data-below-bar] > [data-find-replace]").boundingBox())!;
  const bar = (await find.boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual(formatting.y + formatting.height - 1);
  expect(row.x).toBeCloseTo(shell.x, 0);
  expect(row.width).toBeCloseTo(shell.width, 0);
  expect(bar.x).toBeGreaterThanOrEqual(row.x);
  expect(bar.x + bar.width).toBeLessThanOrEqual(row.x + row.width + 1);
  // Ctrl+F while the row is open (under the bar) moves the caret back into it.
  await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
  await page.keyboard.press("Control+f");
  await expect(find.getByRole("searchbox")).toBeFocused();
});

test("find highlights the results and limits replacement to typed quotes", async ({ page }) => {
  const editor = await openEditor(page);
  const text = "Veza u rečenici. U navodu „tekst veza” i za kraj veza.";
  await page.keyboard.insertText(text);
  await page.keyboard.press("Control+f");
  const find = page.getByRole("search", { name: "Traži" });
  const query = find.getByRole("searchbox");
  const hits = editor.locator("[data-find-hit]");
  const active = editor.locator('[data-find-hit="active"]');

  await query.fill("veza");
  await expect(hits).toHaveCount(3);
  await expect(active).toHaveText("Veza");
  await query.press("Enter");
  await expect(find.getByRole("status")).toHaveText("2 od 3");
  await expect(hits.nth(1)).toHaveAttribute("data-find-hit", "active");
  await query.press("Shift+Enter");
  await expect(hits.first()).toHaveAttribute("data-find-hit", "active");

  await find.getByRole("combobox").selectOption("quote");
  await expect(hits).toHaveCount(1);
  await expect(active).toHaveText("veza");
  await find.getByRole("textbox", { name: "Zamijeni s" }).fill("spoj");
  await find.getByRole("button", { name: "Zamijeni sve" }).click();
  await expect(editor).toContainText("Veza u rečenici. U navodu „tekst spoj” i za kraj veza.");
  await expect(find.getByRole("status")).toHaveText("Zamijenjeno: 1.");
  await query.press("Escape");
  await expect(find).toHaveCount(0);
  await expect(hits).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(editor).toContainText(text);
});

test("/podrijetlo opens the current student's draft and shows its composition before submission", async ({ page }) => {
  await openEditor(page);
  const workId = "00000000-0000-4000-8000-000000000034";
  const vectors = JSON.parse(readFileSync(
    new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
  )) as typeof ContractVectors;
  const composition = vectors.find(v => v.route === "work.origin-composition-second.get" && v.name === "composed")!.response.body;
  await page.route("**/api/v1/student/works", route => route.fulfill({ json: { works: [{
    workId, assignmentId: ID, assignmentTitle: "Ogledni seminar o gradskim vrtovima",
    courseId: COURSE, courseName: "Ogledni kolegij", academicYear: "2026/2027", dueAt: "2099-12-15T22:59:00.000Z",
    state: "in_progress", revision: 1, submittedAt: null, language: "hr",
  }] } }));
  await page.route(`**/api/v1/works/${workId}/origin-composition/v2`, route => route.fulfill({ json: composition }));
  await page.keyboard.type("/podr");
  const option = page.getByRole("option", { name: /\/podrijetlo/ });
  await expect(option).toBeVisible();
  await expect(option).not.toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  // A dev server builds the provenance route on its first visit, so the soft navigation may take a while.
  await expect(page).toHaveURL(new RegExp(`/aplikacija/student/radni-prostor/${ID}/podrijetlo-teksta$`), { timeout: 60_000 });
  await expect(page.locator('li[data-kind="typed"]')).toContainText("50 %");
  await expect(page.locator('li[data-kind="imported_file"]')).toContainText("10 %");
});
