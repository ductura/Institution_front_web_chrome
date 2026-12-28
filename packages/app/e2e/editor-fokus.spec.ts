// Focus mode in the work: only the sheet stays, both side columns are away, and Esc brings them back.
// Every value is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { openDraft } from "./fixtures/editor-draft";
import { expect, test, type Page } from "./fixtures/test";

const rail = (page: Page) => page.getByRole("complementary", { name: "Struktura rada" });
const panel = (page: Page) => page.getByRole("complementary", { name: "Bočni panel" });
const sheet = (page: Page) => page.locator("article[data-sheet-theme]").first();

test.describe("focus mode", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("focus mode leaves only the sheet, and Esc brings both sides back", async ({ page }) => {
    await startWithEditorPanel(page);
    await openDraft(page);
    await expect(rail(page)).toBeVisible();
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Control+.");
    await expect(sheet(page)).toBeVisible();
    await expect(rail(page)).toBeHidden();
    await expect(panel(page)).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(rail(page)).toBeVisible();
    await expect(panel(page)).toBeVisible();
  });
});
