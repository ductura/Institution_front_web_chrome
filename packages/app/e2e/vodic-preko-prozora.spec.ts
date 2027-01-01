// The guide and a modal window over each other froze the window: the guide locks every other part of the page
// (inert), and the modal window lies over the guide, so neither could be used.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

async function open(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
}

test("the window opened over the guide can be typed into", async ({ page }) => {
  await open(page);
  const guide = page.getByRole("button", { name: "Preskoči vodič" });
  await expect(guide).toBeVisible();
  await page.keyboard.press("Control+k");
  const field = page.getByRole("dialog", { name: "Svi alati", exact: true }).getByRole("combobox");
  await field.fill("Sesija", { timeout: 5000 });
  await expect(field).toHaveValue("Sesija");
  await expect(guide).toBeHidden();
});

test("the guide does not come by itself over a window already open", async ({ page }) => {
  await page.addInitScript(() => {
    // The window is opened the moment the sheet is there, before the guide's delay runs out.
    const early = new MutationObserver(() => {
      if (!document.querySelector('.ProseMirror[contenteditable="true"]')) return;
      early.disconnect();
      const dialog = document.createElement("dialog");
      dialog.setAttribute("aria-label", "Obavijest");
      dialog.append(document.createElement("input"));
      document.body.append(dialog);
      dialog.showModal();
      dialog.blur();
    });
    early.observe(document, { childList: true, subtree: true });
  });
  await open(page);
  await page.waitForTimeout(2000);
  await page.getByRole("dialog", { name: "Obavijest" }).locator("input").fill("Sesija", { timeout: 5000 });
  await expect(page.getByRole("button", { name: "Preskoči vodič" })).toHaveCount(0);
});
