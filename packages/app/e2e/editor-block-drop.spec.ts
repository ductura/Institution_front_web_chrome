// ED-POB-82: real pointer capture in the student's scroll box.
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { settle } from "./a11y/check";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { filler } from "./fixtures/long-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

async function sheet(page: Page, list = false) {
  const nodes = Array.from({ length: 28 }, (_, i) => ({
    ...(list && (i === 1 || i === 2) ? { type: "orderedItem", level: i - 1 } : { type: "paragraph" }),
    id: `eeeeeeee-eeee-4eee-8eee-${String(i + 1).padStart(12, "0")}`,
    children: [{ type: "text", text: i < 4 ? `Odlomak ${i + 2}` : filler(50, i + 2), marks: [] }],
  }));
  const work = await openClipboardWork(page, page.context(), nodes);
  const blocks = work.editor.locator(":scope > p").filter({ hasText: /^Odlomak [2-5]$/ });
  await expect(blocks).toHaveCount(4);
  await blocks.first().evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  return { ...work, blocks, nodes };
}

const order = (ids: string) => [...ids].map(n => "Odlomak " + n);
async function grab(page: Page) {
  const grip = page.locator("[data-block-handle]");
  await expect(grip).toBeVisible();
  await grip.hover();
  await page.mouse.down();
}

for (const many of [false, true]) {
  test("drag and undo " + (many ? "two selected blocks" : "one block"), async ({ page }) => {
    test.setTimeout(90_000);
    const { blocks, nodes, seen, stored, replayed } = await sheet(page);
    await blocks.first().click();
    const first = (await blocks.first().boundingBox())!;
    const last = (await blocks.last().boundingBox())!;
    if (many) {
      const second = (await blocks.nth(1).boundingBox())!;
      await page.mouse.move(first.x + 3, first.y + first.height / 2);
      await page.mouse.down();
      await page.mouse.move(second.x + 45, second.y + second.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toContain("Odlomak 2");
    }
    await blocks.first().hover({ position: { x: 8, y: 10 } });
    await grab(page);
    await page.mouse.move(last.x + 40, last.y + last.height - 2, { steps: 6 });
    await expect(page.locator("[data-block-drop]")).toBeVisible();
    await page.mouse.up();
    await expect(blocks).toHaveText(order(many ? "4523" : "3452"));
    const sorted = many ? [2, 3, 0, 1] : [1, 2, 3, 0];
    const moved = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [...sorted.map(i => nodes[i]!), ...nodes.slice(4)] });
    await expect.poll(stored, { timeout: 30_000 }).toBe(moved);
    expect(await replayed()).toBe(moved);
    expect(seen.map(event => event.source)).toEqual(["unattributed"]);
    await page.keyboard.press("Control+z");
    await expect(blocks).toHaveText(order("2345"));
    await page.keyboard.press("Control+Shift+z");
    await expect(blocks).toHaveText(order(many ? "4523" : "3452"));
  });
}

test("holding at the edge scrolls, Escape abandons the drop", async ({ page }) => {
  const { blocks } = await sheet(page);
  const scroll = page.locator("[data-work-scroll]").first();
  const box = (await scroll.boundingBox())!;
  const before = await scroll.evaluate(el => el.scrollTop);
  await blocks.first().hover();
  await grab(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 12);
  await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(before + 60);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-block-drop]")).toBeHidden();
  await page.mouse.up();
  await expect(blocks).toHaveText(order("2345"));
});

test("a range ending inside a nested list cannot detach its parent", async ({ page }) => {
  const { blocks, editor, seen } = await sheet(page, true);
  await expect(editor.locator('p[data-level="1"]')).toContainText("Odlomak 4");
  const first = (await blocks.first().boundingBox())!;
  const second = (await blocks.nth(1).boundingBox())!;
  await page.mouse.move(first.x + 3, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(second.x + 60, second.y + second.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toMatch(/Odlomak 2[\s\S]*Odl/);
  await blocks.first().hover({ position: { x: 8, y: 10 } });
  await expect(page.locator("[data-block-handle]")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await blocks.last().hover();
  await grab(page);
  await page.mouse.move(second.x + 60, second.y + second.height - 2);
  await expect(page.locator("[data-block-drop]")).toBeHidden();
  await page.mouse.up();
  await expect(blocks).toHaveText(order("2345"));
  expect(seen).toHaveLength(0);
});

test("the block grip stays clear of the first letter and the table row handle", async ({ page }) => {
  const { editor } = await openClipboardWork(page, page.context(), [
    { type: "paragraph", id: "eeeeeeee-eeee-4eee-8eee-000000000001", children: [{ type: "text", text: "Mjerenja u gradovima", marks: [] }] },
    { type: "table", id: "eeeeeeee-eeee-4eee-8eee-000000000002", header: true, stripes: false, landscape: false,
      rows: [["Grad", "Broj"], ["Osijek", "15"], ["Rijeka", "24"]] },
  ]);
  const grip = page.locator("[data-block-handle]");
  const text = editor.locator("p").filter({ hasText: "Mjerenja" });
  // Scrolling hides the grip. Finish scrolling before hover moves the pointer.
  await text.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await settle(page);
  await text.hover({ position: { x: 8, y: 10 } });
  await expect(grip).toBeVisible();
  const edge = (await editor.boundingBox())!.x;
  expect(await grip.evaluate(el => el.getBoundingClientRect().right)).toBeLessThan(edge);
  const table = editor.locator('[data-atom="table"]');
  const cell = table.locator('[data-row="1"][data-col="0"]');
  await cell.click();
  const move = table.getByRole("button", { name: "Pomakni redak", exact: true });
  await expect(move).toBeVisible();
  await cell.hover({ position: { x: 8, y: 10 } });
  await expect(grip).toBeVisible();
  await expect.poll(() => move.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
  })).toBe(true);
  // Its three-pixel hit extension is also part of the row control.
  expect(await grip.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual((await move.boundingBox())!.x - 3);
  await grab(page);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(table.locator("tr")).toHaveCount(3);
});
