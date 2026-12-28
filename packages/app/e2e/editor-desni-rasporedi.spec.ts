// The layouts A, B and C of the work's right panel: the settings open from the Mentor tab's own menu, the choice is
// kept and found again after a reload. Every value is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { axe } from "./a11y/check";
import { openDraft } from "./fixtures/editor-draft";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";

const TITLE = "Prilagodi desni panel";
type Layout = "a" | "b" | "c";

const panel = (page: Page) => page.getByRole("complementary", { name: "Bočni panel" });

async function openSettings(page: Page) {
  const own = panel(page).locator("[data-right-settings]").getByRole("button", { name: TITLE, exact: true });
  if (await own.count()) await own.click();
  else {
    // Beside the comments the panel has no button of its own: the entry stands in the Mentor menu.
    const mentor = panel(page).getByRole("tab", { name: /^Mentor/u });
    if (await mentor.count()) await mentor.click();
    await page.getByRole("button", { name: "Više o komentarima i mentoru" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Prilagodi desni panel/u }).click();
  }
  const dialog = page.getByRole("dialog", { name: TITLE, exact: true });
  await expect(dialog, "the panel's settings are open and visible").toBeVisible();
  return dialog;
}

// Tabs, a heading with the open group's name, a strip of icons.
const SHAPE = { a: "[data-right-tabs]", b: "[data-context-heading]", c: '[role="group"][aria-label="Bočni panel"]' };

async function expectShape(page: Page, layout: Layout) {
  for (const [value, selector] of Object.entries(SHAPE)) {
    await expect(panel(page).locator(selector), `shape of layout ${value}`).toHaveCount(value === layout ? 1 : 0);
  }
}

async function pick(page: Page, layout: Layout) {
  const dialog = await openSettings(page);
  await dialog.getByLabel("Raspored", { exact: true }).selectOption(layout);
  await expectShape(page, layout);
  // Whether the window stays after the choice is the last test's question; here only the layout is.
  if (await dialog.isVisible()) await dialog.getByRole("button", { name: "Gotovo" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("the right panel's layouts", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const layout of ["b", "c", "a"] as const) {
    test(`layout ${layout.toUpperCase()} is chosen in the panel's settings and stays after a reload`, async ({ page }, info) => {
      await startWithEditorPanel(page);
      await openDraft(page);
      // The tabs are the default: for them start from another layout, so the choice is a change too.
      if (layout === "a") await pick(page, "b");
      await pick(page, layout);

      await page.reload();
      await expect(page.locator('article[data-sheet-theme] .ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
      await skipGuide(page);
      await expectShape(page, layout);
      await axe(page, info, `right-layout-${layout}`);
    });
  }

  test("the settings stay open after a choice, until Gotovo, and the focus comes back to a button", async ({ page }) => {
    await startWithEditorPanel(page);
    await openDraft(page);
    const dialog = await openSettings(page);
    const layout = dialog.getByLabel("Raspored", { exact: true });
    await layout.selectOption("b");
    await expectShape(page, "b");
    await expect(dialog, "the settings are still open, as the contents' are").toBeVisible();
    await expect(layout).toHaveValue("b");
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("button:focus")).toHaveCount(1);
  });
});
