// ED-POB-83: the handle moves a whole list subtree, one axis per gesture.
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

const original = [0, 0, 1, 2, 0, 1];
const nodes = (levels: number[]) => levels.map((level, i) => ({
  type: "orderedItem", id: `eeeeeeee-eeee-4eee-8eee-${String(i + 1).padStart(12, "0")}`,
  ...(level ? { level } : {}),
  children: [{ type: "text", text: `Korak ${i + 1}`, marks: [] }],
}));

async function open(page: Page) {
  const work = await openClipboardWork(page, page.context(), nodes(original));
  const rows = work.editor.locator("p.ordered-item");
  await expect(rows).toHaveCount(original.length);
  const root = rows.nth(1);
  await root.click();
  const levels = () => rows.evaluateAll(items => items.map(el => Number(el.getAttribute("data-level"))));
  await expect.poll(levels).toEqual(original);

  async function grab() {
    await root.hover();
    const handle = page.locator("[data-block-handle]");
    await expect(handle).toBeVisible();
    await handle.hover();
    const box = (await handle.boundingBox())!;
    await page.mouse.down();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  async function release() {
    await expect(page.locator("[data-block-drop]")).toBeVisible();
    await page.mouse.up();
    await expect(page.locator("[data-block-drop]")).toBeHidden();
  }
  async function recorded(expected: ReturnType<typeof nodes>) {
    const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: expected });
    await expect.poll(work.stored, { timeout: 30_000 }).toBe(jcs);
    expect(await work.replayed()).toBe(jcs);
  }
  return { rows, levels, grab, release, recorded };
}

test("vertical drop keeps both generations with the parent and undoes in one step", async ({ page }) => {
  test.setTimeout(90_000);
  const { rows, levels, grab, release, recorded } = await open(page);
  const last = (await rows.last().boundingBox())!;
  const { x } = await grab();
  await page.mouse.move(x, last.y + last.height - 2, { steps: 8 });
  await release();
  const before = nodes(original);
  const moved = [0, 4, 5, 1, 2, 3].map(i => before[i]!);
  const labels = (items: typeof before) => items.map(item => item.children[0]!.text);
  await expect(rows).toHaveText(labels(moved));
  await expect.poll(levels).toEqual([0, 0, 1, 0, 1, 2]);
  await recorded(moved);
  await page.keyboard.press("Control+z");
  await expect(rows).toHaveText(labels(before));
  await expect.poll(levels).toEqual(original);
  await page.keyboard.press("Control+Shift+z");
  await expect(rows).toHaveText(labels(moved));
});

test("horizontal drops indent and outdent only this subtree, each with a separate undo", async ({ page }) => {
  test.setTimeout(90_000);
  const { levels, grab, release, recorded } = await open(page);
  const deeper = [0, 1, 2, 3, 0, 1];
  for (const by of [1, -1]) {
    const { x, y } = await grab();
    await page.mouse.move(x + by * 48, y, { steps: 6 });
    await expect(page.locator("[data-block-drop]")).toHaveAttribute("data-shift", by > 0 ? "right" : "left");
    await release();
    const expected = by === 1 ? deeper : original;
    await expect.poll(levels).toEqual(expected);
    await recorded(nodes(expected));
  }
  await page.keyboard.press("Control+z");
  await expect.poll(levels).toEqual(deeper);
  await page.keyboard.press("Control+z");
  await expect.poll(levels).toEqual(original);
});

test("a drop cannot separate a neighbouring item from its child", async ({ page }) => {
  const { rows, levels, grab } = await open(page);
  const last = (await rows.last().boundingBox())!;
  const { x } = await grab();
  await page.mouse.move(x, last.y + last.height - 2);
  await expect(page.locator("[data-block-drop]")).toBeVisible();
  await page.mouse.move(x, last.y + 2);
  await expect(page.locator("[data-block-drop]")).toBeHidden();
  await page.mouse.up();
  await expect(rows).toHaveText(original.map((_, i) => `Korak ${i + 1}`));
  await expect.poll(levels).toEqual(original);
});
