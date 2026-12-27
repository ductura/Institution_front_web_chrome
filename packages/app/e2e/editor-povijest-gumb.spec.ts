// ED-POB-71: in the narrow left column "Povijest rada" stands as a tile like its neighbours (icon over the whole label);
// in the layouts with wide rows it stays a row. The server is the VIZ "puno" scenario; every text is invented.
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";
import { PREFERENCES_KEY } from "../../../src/components/editor/layout-prefs/preferences";

async function openRail(page: Page) {
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = generated.answer("student", req.method(), new URL(req.url()).pathname);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  const history = page.locator('[data-rail-open="history"]');
  if (!(await history.isVisible())) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
  await expect(history).toBeVisible();
  return history;
}

/** How the button is laid out, and whether any of its label is cut off. */
const shape = (button: Locator) => button.evaluate((el) => {
  const label = el.querySelector("span")!;
  return {
    direction: getComputedStyle(el).flexDirection,
    icon: getComputedStyle(el, "::before").inlineSize,
    cut: label.scrollWidth > label.clientWidth || el.scrollWidth > el.clientWidth,
  };
});

test.describe("ED-POB-71 Povijest rada, uski stupac 1440 px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the tile matches its neighbour, and in the layout with wide rows it stays a row", async ({ page }) => {
    const history = await openRail(page);
    const neighbour = page.locator('details[data-rail-group="structure"] > summary');
    const box = (await history.boundingBox())!;
    const other = (await neighbour.boundingBox())!;
    expect(Math.abs(box.width - other.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y - other.y)).toBeLessThanOrEqual(1);
    expect(await shape(history)).toEqual({ direction: "column", icon: "18px", cut: false });
    await expect(history).toHaveAccessibleName("Povijest rada");

    await page.evaluate((key) => window.localStorage.setItem(key, JSON.stringify({ left: { layout: "c", mobile: "c" } })), PREFERENCES_KEY);
    await page.reload();
    await expect(history).toBeVisible({ timeout: 20_000 });
    await expect(neighbour).toHaveCount(0);
    expect(await shape(history)).toEqual({ direction: "row", icon: "17px", cut: false });
  });
});

test.describe("ED-POB-71 Povijest rada, ladica 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the wide row in the drawer keeps its whole label", async ({ page }) => {
    const history = await openRail(page);
    expect(await shape(history)).toEqual({ direction: "row", icon: "17px", cut: false });
    await expect(history).toHaveAccessibleName("Povijest rada");
  });
});
