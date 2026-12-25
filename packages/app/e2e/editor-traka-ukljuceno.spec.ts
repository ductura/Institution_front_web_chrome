// ED-DIZ (uključeno, Daniel 9. 12.): a switched-on B, I or marker is seen at a glance on the student bar, a warm tint
// and a line under it, and it goes away when the tool is switched off. Invented assignment, invented server.
import { expect, test, type Page } from "./fixtures/test";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d31";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function openEditor(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o pješčanim dinama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const theme of ["dark", "light"] as const) {
  test(`a switched-on tool is marked on the bar and the mark goes when it is off (${theme})`, async ({ page }) => {
    await openEditor(page);
    await setTheme(page, theme);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ogledna rečenica o dinama");
    await page.keyboard.press("Shift+Home");

    const bold = page.locator('[data-student-tools] [data-toolbar-action="bold"]');
    const italic = page.locator('[data-student-tools] [data-toolbar-action="italic"]');
    await expect(bold).toHaveAttribute("aria-pressed", "false");
    await expect(bold).toHaveCSS("box-shadow", "none");

    await bold.click();
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    await expect(bold).toHaveCSS("box-shadow", /inset/);
    await expect(bold).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    // The tool that is off keeps the plain look beside it.
    await expect(italic).toHaveAttribute("aria-pressed", "false");
    await expect(italic).toHaveCSS("box-shadow", "none");

    await bold.click();
    await expect(bold).toHaveAttribute("aria-pressed", "false");
    await expect(bold).toHaveCSS("box-shadow", "none");
  });
}
