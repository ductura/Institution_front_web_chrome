// ED-POB-77.a: a click on the handle of a block opens the ring of tools for that block; a drag still only moves.
import { setTheme } from "./a11y/check";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, actionTimeout: 15_000 });
const id = (n: number) => `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`;
const nodes = [
  { type: "paragraph", id: id(1), children: [{ type: "text", text: "Prvi ogledni odlomak. Ima dvije rečenice.", marks: [] }] },
  { type: "paragraph", id: id(2), children: [] },
  { type: "table", id: id(3), header: true, stripes: false, landscape: false, rows: [["A", "B"], ["1", "2"]] },
];

test("a click on the handle opens the ring for the whole block, Escape closes it", async ({ page }, info) => {
  test.setTimeout(90_000);
  const { editor, stored } = await openClipboardWork(page, page.context(), nodes);
  await setTheme(page, "light");
  const grip = page.locator("[data-block-handle]");
  const menu = page.locator("[data-editor-ring] [role=menu]");
  const first = editor.locator(":scope > p").first();

  await first.click();
  await first.hover();
  await grip.click();
  await expect(menu.locator('[aria-label="Podebljano"]')).toBeVisible();
  await expect(menu.locator('[aria-label="Naslov"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("Prvi ogledni odlomak. Ima dvije rečenice.");
  await page.screenshot({ path: info.outputPath("handle-ring.png") });
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await first.hover();
  await grip.click();
  await menu.locator('[aria-label="Podebljano"]').click();
  await expect.poll(() => JSON.parse(stored()).nodes[0].children).toEqual([
    expect.objectContaining({ text: "Prvi ogledni odlomak. Ima dvije rečenice.", marks: ["bold"] }),
  ]);

  // An empty line offers what can be put there.
  await editor.locator(":scope > p").nth(1).hover();
  await grip.click();
  await expect(menu.locator('[aria-label="Tablica"]')).toBeVisible();
  await page.keyboard.press("Escape");

  // A table holds no text of its own: its tools are the other part of the card, so nothing opens here.
  await editor.locator('[data-atom="table"]').hover();
  await grip.click();
  await expect(menu).toHaveCount(0);
  expect(JSON.parse(stored()).nodes.map((node: { id: string }) => node.id)).toEqual([id(1), id(2), id(3)]);
});
