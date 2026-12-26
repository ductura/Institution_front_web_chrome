// ED-POB-09, ED-POB-10: what stays on the device. The browser is asked to keep its storage once there is own text, and a
// work opened after the browser was closed stands where the author last wrote. Every value is invented.
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const sheet = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

async function open(page: Page) {
  const fake = generatedServer("puno");
  await page.addInitScript(() => {
    const asked: number[] = [];
    Object.assign(window, { __asked: asked });
    navigator.storage.persisted = async () => false;
    navigator.storage.persist = async () => { asked.push(1); return true; };
  });
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    return response === "hang" ? undefined : route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
}

const asked = (page: Page) => page.evaluate(() => (window as unknown as { __asked: number[] }).__asked.length);

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`a work opened in a new tab stands at the last written place (${size.width})`, async ({ page, context }) => {
    await page.setViewportSize(size);
    await open(page);
    await skipGuide(page);
    expect(await asked(page)).toBe(0);
    // Past the first screen and not the end of the work, where the cursor stands when a work is read from the device.
    const lines = sheet(page).locator("p[data-node-id]");
    await lines.nth(await lines.count() - 2).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Ovdje je autor stao.");
    await expect.poll(() => asked(page)).toBe(1);
    await page.keyboard.type(" Još malo.");
    await page.waitForTimeout(1_500);
    expect(await asked(page)).toBe(1);
    // The tab, and everything only it knew, is gone.
    await page.close({ runBeforeUnload: false });

    const again = await context.newPage();
    await again.setViewportSize(size);
    await open(again);
    const place = sheet(again).locator("p", { hasText: "Ovdje je autor stao. Još malo." });
    await expect(place).toBeInViewport({ timeout: 20_000 });
    // The keyboard of a phone is not raised by itself.
    expect(await sheet(again).evaluate((el) => el === document.activeElement)).toBe(false);
  });
}
