// ED-OGL-15: the reading view keeps the tool row, as the sample's read row does (workspace.js:98-99): versions, text size,
// reading aloud, Svi alati and the focus button. No writing tool is in it, the sheet stays read-only whatever is pressed,
// and the writing tools come back with Pisanje. Invented assignment, invented server.
import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { allTools } from "./fixtures/bar-tool";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c63";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d63";
const SCOPE = "d".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function open(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { roles: ["student"], displayName: null, institution: { slug: "demo", displayName: "Ogledni fakultet" },
      journalScope: SCOPE, sessionTag: "e".repeat(64) },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const row = (page: Page) => page.locator("[data-student-tools]:visible").first();
const ON_ROW = ["bold", "italic", "block", "bulletList", "undo", "redo"];
// The marker is in Svi alati while writing, as in the sample; it must not come back on the reading row.
const WRITING = [...ON_ROW, "marker"];

test("Čitanje keeps the tool row with the sample's reading tools and no writing tool", async ({ page }, info) => {
  const editor = await open(page);
  await editor.focus();
  await page.keyboard.insertText("Bilješka o uzorku.");
  await expect(editor).toContainText("Bilješka o uzorku.");
  for (const id of ON_ROW) await expect(row(page).locator(`[data-toolbar-action="${id}"]:visible`).first()).toBeVisible();

  const modes = page.getByRole("navigation", { name: "Način rada" });
  await modes.getByRole("button", { name: "Čitanje" }).click();
  const sheet = page.locator(".editor-surface .ProseMirror").first();
  await expect(sheet).toHaveAttribute("contenteditable", "false");
  const bar = row(page);
  await expect(bar).toBeVisible();
  for (const tool of ["history", "zoom-out", "zoom-reset", "zoom-in", "read", "focus"]) {
    await expect(bar.locator(`[data-tool="${tool}"]`).first()).toBeVisible();
  }
  const all = bar.getByRole("button", { name: "Svi alati i naredbe", exact: true });
  await expect(all).toBeVisible();
  // Each tool shows its own icon: a mask that does not load leaves a filled square.
  for (const tool of ["history", "zoom-out", "zoom-in", "read", "focus"]) {
    expect(await bar.locator(`[data-tool="${tool}"]`).first().evaluate((el) => getComputedStyle(el, "::before").maskImage), tool).toMatch(/^url\(/u);
  }
  for (const id of WRITING) await expect(bar.locator(`[data-toolbar-action="${id}"]`)).toHaveCount(0);
  for (const tool of ["insert", "cite", "comment", "hole"]) await expect(bar.locator(`[data-tool="${tool}"]`)).toHaveCount(0);
  await axe(page, info, "citanje-traka", { singleDocument: true });

  const text = await sheet.textContent();
  // Text size: one step up, then back to 100 %.
  const reset = bar.locator('[data-tool="zoom-reset"]');
  await expect(reset).toHaveText("100 %");
  await bar.getByRole("button", { name: "Povećaj tekst" }).click();
  await expect(reset).not.toHaveText("100 %");
  await reset.click();
  await expect(reset).toHaveText("100 %");

  // Typing and every button of the row leave the text as it is.
  await sheet.click({ force: true });
  await page.keyboard.type("Tipkanje u čitanju.");
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Control+z");
  expect(await sheet.textContent()).toBe(text);
  for (const tool of ["history", "read"]) {
    await bar.locator(`[data-tool="${tool}"]`).click();
    await expect(page.getByRole("dialog").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  expect(await sheet.textContent()).toBe(text);

  // Focus: the button and the Svi alati entry name the way out while it is on.
  const focus = bar.locator('[data-tool="focus"]');
  await expect(focus).toHaveAttribute("aria-label", "Fokus");
  await focus.click();
  await expect(focus).toHaveAttribute("aria-label", "Izađi iz fokusa");
  await all.click();
  const palette = allTools(page);
  await expect(palette.list.getByRole("option", { name: /^Izađi iz fokusa/u })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette.dialog).toHaveCount(0);
  await focus.click();
  await expect(focus).toHaveAttribute("aria-label", "Fokus");
  expect(await sheet.textContent()).toBe(text);

  // Back to Pisanje: the writing tools return and the text is still the student's.
  await modes.getByRole("button", { name: "Pisanje" }).click();
  await expect(editor).toHaveAttribute("contenteditable", "true");
  for (const id of ON_ROW) await expect(row(page).locator(`[data-toolbar-action="${id}"]:visible`).first()).toBeVisible();
  await expect(row(page).locator('[data-tool="history"]')).toHaveCount(0);
  await expect(editor).toContainText("Bilješka o uzorku.");
});
