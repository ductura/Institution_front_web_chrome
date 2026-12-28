import { expect, test } from "./fixtures/test";
import { longWork, openInEditor } from "./fixtures/long-work";

for (const width of [390, 1440]) {
  test(`ED-POB-03: Escape selects only the current block without editing the work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const editor = await openInEditor(page, (await longWork()).document);
    const block = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." }).first();
    await block.click({ position: { x: 30, y: 8 } });
    const text = await block.textContent();
    expect(text).toContain("Završni ogledni odlomak.");
    const before = await editor.textContent();
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(text);
    await expect(editor).toBeFocused();
    expect(await editor.textContent()).toBe(before);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => page.evaluate(() => getSelection()?.isCollapsed)).toBe(true);
    expect(await editor.textContent()).toBe(before);
  });
}
