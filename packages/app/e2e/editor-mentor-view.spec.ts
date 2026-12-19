// ED-MENTOR-POGLED (replaces editor-teacher-preview.spec.ts and editor-teacher-preview-layout.spec.ts, whose separate
// "Kako vidi nastavnik" page was removed): the Mentor switch in the student's top bar shows the mentor's view on the
// same page, as in the ogledni rad. The text turns read only, the right panel goes to the Mentor tab with the open
// topics, nothing is written while it is on, and a second click brings writing back. The server is the VIZ "puno"
// scenario; every person, text and identifier is invented.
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
  await page.goto(PATH);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await expect(page.locator(".ProseMirror")).toBeVisible();
  return { writes };
}

for (const width of [1440, 400]) {
  test(`the mentor's view at ${width} px stays on the page, reads only and goes back to writing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { writes } = await open(page);
    const text = page.locator(".ProseMirror");
    const mentor = page.locator("button[data-mentor-switch]");
    await expect(page.locator('a[href*="kako-vidi-nastavnik"]')).toHaveCount(0);
    await expect(mentor).toHaveAttribute("aria-pressed", "false");
    await expect(text).toHaveAttribute("contenteditable", "true");

    // The switch may sit in a collapsed slot on a phone; its own click is what the test checks.
    await mentor.evaluate((button: HTMLButtonElement) => button.click());
    await expect(mentor).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(new RegExp(`${PATH}$`));
    await expect(text).toHaveAttribute("contenteditable", "false");
    const before = await text.innerText();
    await text.click({ position: { x: 20, y: 20 }, timeout: 2000 }).catch(() => undefined);
    await page.keyboard.type("x");
    expect(await text.innerText()).toBe(before);
    expect(writes).toEqual([]);
    if (width === 1440) {
      const tab = page.locator("[data-mentor-tab]");
      await expect(tab).toBeVisible();
      await expect(tab).toHaveAttribute("data-show", "open");
      await expect(tab.locator(".mentor-tab__ask")).toBeDisabled();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await mentor.evaluate((button: HTMLButtonElement) => button.click());
    await expect(mentor).toHaveAttribute("aria-pressed", "false");
    await expect(text).toHaveAttribute("contenteditable", "true");
  });
}
