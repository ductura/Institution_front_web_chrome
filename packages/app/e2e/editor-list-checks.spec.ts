// ED-POB-120: the student turns a bullet list into a list with checkboxes and ticks an item.
import { expect, test } from "./fixtures/test";
import { openWork } from "./fixtures/list-work";

for (const width of [1440, 390]) {
  test(`a list takes checkboxes and an item is ticked at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await editor.getByText("Prvi korak").click();
    await page.keyboard.press("ControlOrMeta+Shift+Digit8");
    const bullet = editor.locator('p[data-block="bullet-item"]');
    const openMarker = async () => {
      const box = (await bullet.boundingBox())!;
      await page.mouse.click(box.x - 8, box.y + box.height / 2);
      return page.getByRole("dialog");
    };
    await (await openMarker()).getByRole("button", { name: "Popis s kvačicama" }).click();
    await expect(bullet).toHaveCSS("list-style-type", '"☐ "');
    // A second click on the same spot at once would count as a double click.
    await editor.getByText("Prvi korak").click();
    const dialog = await openMarker();
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/kvacice-${width}.png`, animations: "disabled" });
    await dialog.getByRole("button", { name: "Stavka je označena" }).click();
    await expect(dialog).toBeHidden();
    await expect(bullet).toHaveCSS("list-style-type", '"☒ "');
  });
}
