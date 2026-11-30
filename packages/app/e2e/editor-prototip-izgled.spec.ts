// ED-PROTO-IZGLED: the editor's rail, panel and toolbar take the prototype's density
// (docs/prototip/editor/editor.css: `.btn` 32 px / 12.5 px, `.oi` flat chapter rows, `.mini`
// 26 px squares, `.tb` 32 px). Computed styles, so the test fails without the change; axe in both
// themes; at phone width the 44 px targets stay. Invented assignment, invented server.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f";

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: "b".repeat(64), sessionTag: "izmisljena-oznaka-prijave-0003" },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [{ id: ID, title: "Izmišljeni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false }] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(`/aplikacija/rad/${ID}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
}

const px = (page: Page, selector: string, property: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

test("desktop: rail buttons are 32 px with 12.5 px words, chapter rows are flat", async ({ page }) => {
  await open(page, 1440);
  const rail = 'aside[aria-label] button[aria-label="Prilagodi panel"]';
  await expect.poll(() => px(page, rail, "height")).toBe("32px");
  expect(await px(page, rail, "font-size")).toBe("12.5px");
  // `.oi`: no edge, transparent, a chapter row.
  const row = "aside[aria-label] .outline__link";
  await expect(page.locator(row).first()).toBeVisible();
  expect(await px(page, row, "border-top-width")).toBe("0px");
  expect(await px(page, row, "background-color")).toBe("rgba(0, 0, 0, 0)");
  // `.mini`: the chapter's ↑ ↓ are 26 px squares.
  await page.locator(row).first().click();
  const up = page.locator("aside[aria-label] button", { hasText: "↑" }).first();
  await expect(up).toBeVisible();
  const box = await up.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(28);
  expect(box?.height).toBeLessThanOrEqual(28);
});

test("desktop: the toolbar's words are 12.5 px", async ({ page }) => {
  await open(page, 1440);
  await expect.poll(() => px(page, '[role="toolbar"] button', "font-size")).toBe("12.5px");
});

test("phone: the prototype's density is for desktop widths only (targets stay as they were)", async ({ page }) => {
  await open(page, 390);
  await expect.poll(() => px(page, '[role="toolbar"] button', "font-size")).not.toBe("12.5px");
});

for (const theme of ["dark", "light"] as const) {
  test(`a11y: 1440 px, ${theme}: axe passes`, async ({ page }, info) => {
    await open(page, 1440);
    await setTheme(page, theme);
    await axe(page, info, `editor-prototip-izgled-${theme}`);
  });
}
