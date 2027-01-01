// ED-POB-120: the student types their own sign for a bullet list in the window of the marker.
import { expect, test } from "./fixtures/test";
import { openWork } from "./fixtures/list-work";

for (const width of [1440, 390]) {
  test(`a list takes the student's own sign at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await editor.getByText("Prvi korak").click();
    await page.keyboard.press("ControlOrMeta+Shift+Digit8");
    const bullet = editor.locator('p[data-block="bullet-item"]');
    const box = (await bullet.boundingBox())!;
    await page.mouse.click(box.x - 8, box.y + box.height / 2);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Vlastiti znak" }).fill("✓");
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/vlastiti-znak-${width}.png`, animations: "disabled" });
    await dialog.getByRole("textbox", { name: "Vlastiti znak" }).press("Enter");
    await expect(dialog).toBeHidden();
    await expect(bullet).toHaveCSS("list-style-type", '"✓ "');
  });
}
