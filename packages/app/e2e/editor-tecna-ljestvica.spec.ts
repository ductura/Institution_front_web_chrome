// ED-TECNA-LJESTVICA: above 1440 px the editor grows in proportion (editor-scale.ts, `zoom` on the body), so a wide
// screen shows the same sheet, only larger. The page count does not depend on the window, and what floats over the
// text (the selection bubble) still sits on the text. The server is the VIZ "puno" scenario; every text is invented.
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { generatedServer } from "./viz/server";
import { clickBarTool } from "./fixtures/bar-tool";

async function student(page: Page) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

// The guide opens with the editor, so it is skipped once the editor is there (a slow first load would miss it).
async function open(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto(`/aplikacija/rad/${T1}`);
  await expect(page.getByRole("textbox", { name: "Tekst rada", exact: true })).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
}

const scaleOf = (page: Page) => page.evaluate(() => ({
  scale: getComputedStyle(document.documentElement).getPropertyValue("--editor-scale").trim(),
  zoom: (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1,
}));
const pagesOf = (page: Page) => page.evaluate(() => document.querySelectorAll(".ductura-page-gap").length);

test("ED-TECNA-LJESTVICA: at 1920 the editor is larger, with the same pages and the bubble on the text", async ({ page }, info) => {
  await student(page);
  await open(page, 1440, 900);
  expect((await scaleOf(page)).zoom).toBe(1);
  const pagesAt1440 = await pagesOf(page);

  await open(page, 1920, 1080);
  const { scale, zoom } = await scaleOf(page);
  expect(scale).toBe("1.33");
  expect(zoom).toBeCloseTo(1.33, 2);
  await expect.poll(() => pagesOf(page)).toBe(pagesAt1440);
  await test.step("axe, 1920 px", () => axe(page, info, "editor-1920"));

  // Select a word; the bubble is centred on it and right next to it (above, or below near the top), in screen px.
  // Unscaled sums would put it about a third of the screen away.
  const editor = page.getByRole("textbox", { name: "Tekst rada", exact: true });
  await editor.locator("p").first().dblclick();
  const bubble = page.getByRole("toolbar", { name: "Radnje za označeni tekst" });
  await expect(bubble).toBeVisible();
  const word = await page.evaluate(() => {
    const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
    return { centre: r.left + r.width / 2, top: r.top, bottom: r.bottom };
  });
  const box = (await bubble.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - word.centre)).toBeLessThan(box.width / 2);
  const gap = box.y + box.height <= word.top + 1 ? word.top - (box.y + box.height) : box.y - word.bottom;
  expect(gap).toBeGreaterThanOrEqual(-1);
  expect(gap).toBeLessThan(40);

  // A wide, short window: the height decides, so the editor does not grow past what fits.
  await page.setViewportSize({ width: 2560, height: 800 });
  await expect.poll(async () => (await scaleOf(page)).scale).toBe("1.05");
});

test("ED-TECNA-LJESTVICA: at 1920 the / menu opens at the caret, in screen px", async ({ page }) => {
  await student(page);
  await open(page, 1920, 1080);
  const editor = page.getByRole("textbox", { name: "Tekst rada", exact: true });
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" /");
  const caret = await page.evaluate(() => {
    const r = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
    return { left: r.left, top: r.top, bottom: r.bottom };
  });
  await expect(page.getByRole("listbox").first()).toBeVisible();
  // The menu is placed from a hidden fixed anchor at the caret. The anchor is written in the zoomed body's CSS px, so on
  // screen it sits on the caret; screen px written as CSS px would put it a third further right and down.
  const anchor = await page.evaluate(() => {
    const span = [...document.querySelectorAll<HTMLElement>("body > span[aria-hidden='true']")].find((s) => s.style.height)!;
    const r = span.getBoundingClientRect();
    return { left: r.left, top: r.top, bottom: r.bottom };
  });
  expect(Math.abs(anchor.left - caret.left)).toBeLessThan(2);
  expect(Math.abs(anchor.top - caret.top)).toBeLessThan(2);
  expect(Math.abs(anchor.bottom - caret.bottom)).toBeLessThan(2);
});

test("ED-TECNA-LJESTVICA: at 2560 x 1440 the Prečaci dialog stays inside the window", async ({ page }) => {
  await student(page);
  await open(page, 2560, 1440);
  expect((await scaleOf(page)).scale).toBe("1.78");
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /^Prečaci/ }).click();
  const dialog = page.getByRole("dialog", { name: "Prečaci" });
  await expect(dialog).toBeVisible();
  // The shared limits divide the viewport by --shell-zoom, which the editor ties to its own zoom.
  const box = (await dialog.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(1440);
});
