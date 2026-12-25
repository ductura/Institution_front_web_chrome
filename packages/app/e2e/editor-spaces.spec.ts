// A space typed at the end of a full line stays there, as in Word: the cursor stays on the sheet and the next word opens the
// next line at its edge. Invented text only.
import { expect, test, type Page } from "./fixtures/test";
import { filler, longWork, openInEditor } from "./fixtures/long-work";

/** The cursor, the text's room and the paragraph the cursor is in. */
const caret = (page: Page) => page.evaluate(() => {
  const selection = getSelection()!;
  const range = selection.getRangeAt(0);
  const node = range.startContainer as Text;
  const paragraph = node.parentElement!.closest("p")!;
  const { left, right } = paragraph.getBoundingClientRect();
  const box = range.getClientRects()[0] ?? range.getBoundingClientRect();
  return { x: box.left, bottom: box.bottom, height: box.height, left, right, lines: Math.round(paragraph.getBoundingClientRect().height / parseFloat(getComputedStyle(paragraph).lineHeight)) };
});

for (const width of [390, 1440]) {
  test(`spaces at the end of a full line do not open the next one, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openInEditor(page, (await longWork()).document);
    await editor.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type(filler(6, 3));
    const before = await caret(page);
    // More spaces than any line has room for.
    await page.keyboard.type(" ".repeat(160));
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/razmaci-${width}.png`, caret: "initial" });
    const after = await caret(page);
    expect(after.lines).toBe(before.lines);
    expect(after.height).toBeGreaterThan(8);
    expect(after.x).toBeGreaterThan(after.left);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.keyboard.type("riječ");
    const word = await caret(page);
    expect(word.lines).toBe(before.lines + 1);
    // The word starts at the edge of the text: the cursor is a word away from it.
    expect(word.x - word.left).toBeLessThan(60);
    // Every space is in the text.
    expect(await editor.locator("p").filter({ hasText: "Odlomak 3 " }).last().textContent()).toContain(" ".repeat(160) + "riječ");
  });
}
