// ED-POB-102: only the click on blank paper inserts a paragraph. Opening the ring is not an edit.
import { setTheme } from "./a11y/check";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 1000 } });
const nodes = [
  { type: "table", id: "eeeeeeee-eeee-4eee-8eee-000000000001", header: true, stripes: true, landscape: false, rows: [["A", "B"], ["1", "2"]] },
  { type: "image", id: "eeeeeeee-eeee-4eee-8eee-000000000002", widthPercent: 60, align: "center", landscape: false, title: "Vrt" },
];
const button = "[data-editor-ring] > button[data-on]";
const plus = "[data-editor-ring] > button[data-gap-insertion]";
const symbol = 'path[d="M-5 0H5M0 -5V5"]';

for (const [index, where] of ["before", "between", "after"].entries()) {
  test(`the plus ${where} the objects opens the empty line tools without another edit`, async ({ page }) => {
    test.setTimeout(90_000);
    const { editor, stored, replayed, seen } = await openClipboardWork(page, page.context(), nodes);
    await setTheme(page, index === 1 ? "dark" : "light");
    const table = editor.locator('[data-atom="table"]').first();
    const image = editor.locator("figure[data-image]").first();
    await image.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const a = (await table.boundingBox())!;
    const b = (await image.boundingBox())!;
    const y = [a.y - 3, (a.y + a.height + b.y) / 2, b.y + b.height + 3][index]!;
    await page.mouse.click(a.x + 80, y);
    const line = editor.locator(":scope > p");
    await expect(line).toHaveCount(1);
    const dot = page.locator(plus);
    const sign = dot.locator(symbol);
    await expect(sign).toBeVisible();
    const box = (await dot.boundingBox())!;
    const mark = (await sign.boundingBox())!;
    expect(Math.abs(mark.x + mark.width / 2 - box.x - box.width / 2)).toBeLessThan(1);
    expect(Math.abs(mark.y + mark.height / 2 - box.y - box.height / 2)).toBeLessThan(1);
    expect(await sign.evaluate(el => {
      const luminance = (rgb: string) => rgb.match(/\d+/g)!.reduce((sum, channel, i) => {
        const c = Number(channel) / 255;
        return sum + [0.2126, 0.7152, 0.0722][i]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      }, 0);
      const ink = luminance(getComputedStyle(el).stroke);
      const paper = luminance(getComputedStyle(el.parentElement!.querySelector('circle[r="16.5"]')!).fill);
      return (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
    })).toBeGreaterThanOrEqual(3);
    await expect.poll(() => JSON.parse(stored()).nodes.length).toBe(3);
    const saved = stored();
    const expected: unknown[] = [...nodes];
    expected.splice(index, 0, { type: "paragraph", id: expect.any(String), children: [] });
    expect(JSON.parse(saved).nodes).toEqual(expected);
    const count = seen.length;
    expect(seen.map(event => event.source)).toEqual(["unattributed"]);
    if (index === 1) {
      await page.keyboard.press("Tab");
      await expect(dot).toBeFocused();
      await page.keyboard.press("Enter");
    } else await dot.click();
    const menu = page.locator("[data-editor-ring] [role=menu]");
    await expect(menu.locator('[aria-label="Naslov"]')).toBeVisible();
    await expect(menu.locator('[aria-label="Tablica"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(line).toBeEmpty();
    expect(stored()).toBe(saved);
    expect(seen).toHaveLength(count);
    expect(await replayed()).toBe(saved);
    if (index === 1) await page.keyboard.press("Shift+Tab");
    await page.keyboard.type("R");
    await expect(line).toHaveText("R");
    await expect(page.locator(plus)).toHaveCount(0);
    await expect.poll(() => JSON.parse(stored()).nodes[index].children[0]?.text).toBe("R");
    expect(seen.slice(count).map(event => event.source)).toEqual(["editor"]);
  });
}

test("an ordinary blank line retains its dot, and a cell or final picture is still selectable", async ({ page }) => {
  test.setTimeout(90_000);
  const ordinary = { type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000003", children: [] };
  const { editor, seen } = await openClipboardWork(page, page.context(), [nodes[0], ordinary, nodes[1]]);
  const line = editor.locator(":scope > p");
  await line.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const first = (await editor.locator('[data-atom="table"]').first().boundingBox())!;
  // Outside the narrow strip, and even in it with a modifier, this is not a request for a line.
  await page.mouse.click(first.x + 80, first.y - 30);
  await page.keyboard.down("Shift");
  await page.mouse.click(first.x + 80, first.y - 3);
  await page.keyboard.up("Shift");
  await expect(line).toHaveCount(1);
  await line.click();
  await expect(page.locator(button)).toBeVisible();
  await expect(page.locator(plus)).toHaveCount(0);
  const cell = editor.locator('[data-row="0"][data-col="0"]').first();
  await cell.click();
  await expect(cell).toBeFocused();
  const image = editor.locator("figure[data-image]");
  await image.click();
  await expect(image).toHaveClass(/ProseMirror-selectednode/);
  await expect(line).toHaveCount(1);
  await expect(page.locator(plus)).toHaveCount(0);
  expect(seen).toHaveLength(0);
});

test("dragging from text to the bare margin under the last picture keeps the selection and adds no line", async ({ page }) => {
  test.setTimeout(90_000);
  const text = "Odabir do kraja teksta";
  const paragraph = { type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000003", children: [{ type: "text", text, marks: [] }] };
  const { editor, stored, seen } = await openClipboardWork(page, page.context(), [paragraph, nodes[1]]);
  const before = stored();
  await editor.locator(":scope > p").click();
  const image = editor.locator("figure[data-image]");
  await image.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const line = editor.locator(":scope > p");
  const start = await line.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rect = range.getBoundingClientRect();
    return { x: rect.left + 1, y: rect.top + rect.height / 2, right: rect.right };
  });
  const box = (await image.boundingBox())!;
  const end = { x: box.x + 80, y: box.y + box.height + 3 };
  expect(await editor.evaluate((el, point) => document.elementFromPoint(point.x, point.y) === el.parentElement, end)).toBe(true);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.right, start.y, { steps: 6 });
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toContain(text);
  await page.mouse.up();
  await expect(line).toHaveCount(1, { timeout: 3000 });
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toContain(text);
  await expect(page.locator(plus)).toHaveCount(0);
  expect(stored()).toBe(before);
  expect(seen).toHaveLength(0);
});
