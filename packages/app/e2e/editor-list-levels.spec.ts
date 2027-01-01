// ED-V5-ODLOMAK-WEB: a nested list in a work of document v5. Tab takes an item down to the ninth level and no
// further, every level has its mark and its own indent, and the deepest one still fits a phone. Synthetic text only.
import { openWork } from "./fixtures/list-work";
import { expect, test } from "./fixtures/test";

for (const width of [1440, 390]) {
  test(`Tab nests a list down to the ninth level at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await editor.getByText("Prvi korak").click();
    await page.keyboard.press("ControlOrMeta+Shift+Digit7");
    for (let level = 1; level <= 8; level += 1) {
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.type(`Razina ${level + 1}`);
    }
    await page.keyboard.press("Tab");

    const items = editor.locator("p.ordered-item");
    await expect(items).toHaveCount(9);
    const drawn = await items.evaluateAll((all) => all.map((item) => ({
      level: item.getAttribute("data-level"), mark: item.getAttribute("data-number"), left: item.getBoundingClientRect().left,
    })));
    expect(drawn.map(({ level }) => level)).toEqual([null, "1", "2", "3", "4", "5", "6", "7", "8"]);
    expect(drawn.map(({ mark }) => mark)).toEqual(["1.", "a)", "i.", "1.", "a)", "i.", "1.", "a)", "i."]);
    for (let at = 1; at < drawn.length; at += 1) expect(drawn[at]!.left).toBeGreaterThan(drawn[at - 1]!.left + 8);
    // On the A4 sheet a level is a quarter of an inch, the step of the exported files (editor-core lists/indent-step.ts).
    if (width === 1440) {
      const sheet = (await page.locator(".sheet[data-paged]").first().boundingBox())!.width;
      expect((drawn[8]!.left - drawn[0]!.left) / 8 / sheet * 21).toBeCloseTo(0.635, 2);
    }
    // The deepest item keeps its words on one line, inside the sheet.
    const last = await items.last().evaluate((item) => ({ wide: item.scrollWidth - item.clientWidth, right: item.getBoundingClientRect().right, sheet: item.parentElement!.getBoundingClientRect().right }));
    expect(last.wide).toBeLessThanOrEqual(1);
    expect(last.right).toBeLessThanOrEqual(last.sheet + 1);

    // The same item as a bullet keeps its level and is still set in.
    await page.keyboard.press("ControlOrMeta+Shift+Digit8");
    const bullet = editor.locator('p[data-block="bullet-item"]');
    await expect(bullet).toHaveAttribute("data-level", "8");
    await expect(bullet).toHaveCSS("list-style-type", "square");
    expect((await bullet.boundingBox())!.x).toBeGreaterThan(drawn[7]!.left);
    await page.keyboard.press("ControlOrMeta+Shift+Digit7");

    await page.keyboard.press("Shift+Tab");
    await expect(items.last()).toHaveAttribute("data-level", "7");
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/popis-${width}.png` });
  });
}
