// The top bar and the phone dock open comments while a draft is being written.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const PATH = `/aplikacija/student/radni-prostor/${T1}`;

async function open(page: Page) {
  const server = generatedServer("puno");
  const writes: string[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (/\/commit(?:\/|$)/.test(path)) writes.push(path);
    const result = server.answer("student", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await startWithEditorPanel(page);
  await page.goto(PATH);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await expect(page.locator(".ProseMirror")).toBeVisible();
  return { writes };
}

for (const width of [1440, 400, 320]) {
  const phone = width < 600;
  test.describe(`draft at ${width} px`, () => {
    test.use({ hasTouch: phone, viewport: { width, height: 844 } });
    test("Mentor opens comments without switching to review or losing the draft", async ({ page }) => {
      const { writes } = await open(page);
      const text = page.locator(".ProseMirror");
      const mentor = page.locator("button[data-mentor-switch]");
      await expect(page.locator('a[href*="kako-vidi-nastavnik"]')).toHaveCount(0);
      await expect(mentor).toHaveAttribute("title", "Komentari mentora");
      await expect(mentor).not.toHaveAttribute("aria-pressed");
      await expect(text).toHaveAttribute("contenteditable", "true");
      const before = await text.innerText();

      if (phone) {
        await page.locator('[data-student-dock=""] [data-dock="mentor"]').tap();
      } else {
        await page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab", { name: /^Izvori/u }).click();
        await mentor.click();
      }
      const tab = page.locator("[data-mentor-tab]:visible");
      await expect(tab).toBeVisible();
      await expect(tab.locator(".mentor-tab__ask")).toBeEnabled();
      await expect(page).toHaveURL(new RegExp(`${PATH}$`));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (phone) {
        const sheet = page.locator('dialog[data-drawer-side="right"]');
        await sheet.locator('[data-student-dock="sheet"] [data-dock="write"]').tap();
        await expect(sheet).toBeHidden();
      }
      await expect(text).toHaveAttribute("contenteditable", "true");
      expect(await text.innerText()).toBe(before);
      expect(writes).toEqual([]);
      await text.focus();
      await page.keyboard.insertText("Dopuna uvoda.");
      await expect(text).toContainText("Dopuna uvoda.");
    });
  });
}
