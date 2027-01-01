import { SCREENS } from "./a11y/screens";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

// The tools at the foot of the left panel are tiles: an icon over a label of up to two lines, inside the tile.
for (const theme of ["light", "dark"] as const) {
  test(`left panel tools keep their labels inside the tile (${theme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await otvori(page, SCREENS.find(({ name }) => name === "student: rad")!, "puno");
    await skipGuide(page);
    await setTheme(page, theme);
    const tiles = page.locator('[data-rail-sections] > :is([data-rail-row="find"], [data-rail-open="history"])');
    await expect(tiles).toHaveCount(2);
    // Keyboard focus draws the tile's box, so the picture shows whether the label is inside it.
    await page.keyboard.press("Shift");
    await tiles.first().focus();
    await expect(tiles.first()).toBeFocused();
    if (process.env.SNIMKE) {
      await page.locator("[data-rail-scroll]").screenshot({ path: `${process.env.SNIMKE}/ploca-1440-${theme}.png` });
    }
    for (const tile of await tiles.all()) {
      expect(await tile.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
    }
  });
}
