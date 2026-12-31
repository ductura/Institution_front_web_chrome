// ED-POB-21 (first slice): a finding with a known place is underlined in the text, also after the window with
// the list "Provjere" is closed; "Nije greška" removes the underline. Every text is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

async function student(page: Page) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

async function openWork(page: Page) {
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  return sheet;
}

async function openChecks(page: Page) {
  await page.getByRole("tab", { name: /Pregled/ }).click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.locator("[data-pregled]").getByRole("button", { name: "Provjere", exact: true }).click();
}

test("ED-POB-21: a listed finding is underlined in the text until it is marked as not an error", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await student(page);
  await startWithEditorPanel(page);
  const sheet = await openWork(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Zamišljeni udio iznosi [?] posto.");
  await openChecks(page);

  const marked = sheet.locator('[data-finding="hole"]').filter({ hasText: "[?]" });
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveCSS("text-decoration-style", "wavy");
  await page.getByRole("button", { name: "Zatvori" }).first().click();
  await expect(page.locator("[data-pregled]").getByRole("list", { name: "Nalazi pregleda" })).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(marked).toBeInViewport();
  await page.screenshot({ path: "../../docs/snimke/ED-POB-21/racunalo.png" });

  // A click on the underlined place opens the list with the focus on its card.
  await marked.click();
  const row = page.getByRole("list", { name: "Nalazi pregleda" }).getByRole("listitem").filter({ hasText: "udio iznosi" });
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
  await row.getByRole("button", { name: "Nije greška" }).click();
  await expect(marked).toHaveCount(0);
});

const windowDialog = (page: Page) => page.getByRole("dialog", { name: "Svi alati pregleda" });

async function openWithText(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await student(page);
  await startWithEditorPanel(page);
  const sheet = await openWork(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  return sheet;
}

test("ED-POB-21: clicking underlined text and closing the card leaves the writer at the clicked spot", async ({ page }) => {
  const sheet = await openWithText(page);
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Zamišljeni udio iznosi [?] posto.");
  await openChecks(page);
  const marked = sheet.locator('[data-finding="hole"]').filter({ hasText: "[?]" });
  await expect(marked).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(windowDialog(page)).toBeHidden();

  await marked.click();
  await expect(windowDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(windowDialog(page)).toBeHidden();
  await expect(sheet).toBeFocused();
  await page.keyboard.type("X");
  await expect(sheet).toContainText(/\[X\?\]|\[\?X\]|\[X\]|X\[\?\]|\[\?\]X/);
});

test("ED-POB-21: a double click on underlined text selects the word and opens nothing", async ({ page }) => {
  const sheet = await openWithText(page);
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Zamišljeni udio iznosi [?] posto.");
  await openChecks(page);
  const marked = sheet.locator('[data-finding="hole"]').filter({ hasText: "[?]" });
  await expect(marked).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(windowDialog(page)).toBeHidden();

  await marked.dblclick();
  await page.keyboard.type("dvanaest");
  await expect(sheet).toContainText("dvanaest");
  await expect(sheet).not.toContainText("[?]");
  await expect(windowDialog(page)).toBeHidden();
});
