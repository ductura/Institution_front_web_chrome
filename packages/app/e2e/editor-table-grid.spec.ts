// ED-POB-80: Umetni offers the small grid separately from the full table dialog.
import type { Editor } from "@tiptap/core";
import type { Plugin } from "@tiptap/pm/state";
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

const nodes = ["Prije", "", "Poslije"].map((text, i) => ({
  type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa" + i,
  children: text ? [{ type: "text", text, marks: [] }] : [],
}));
const grid = (page: Page) => page.locator("[data-quick-table]");
async function quickAction(page: Page) {
  await clickBarTool(page, "insert", /^Umetni\b/u);
  return page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Brzo umetanje tablice/u });
}

test("a single press inserts at the empty line without a second dialog and one undo removes it", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  await editor.locator(":scope > p").nth(1).click();
  await (await quickAction(page)).click();
  await expect(grid(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Eight columns on the shared picker. The eleventh square chooses two rows and three columns.
  await grid(page).locator("[data-table-size] button").nth(10).click();
  const table = editor.locator('[data-atom="table"]');
  await expect(table.locator("[data-row]")).toHaveCount(6);
  await expect(table.locator('[data-row="1"][data-col="2"]')).toHaveCount(1);
  await expect(table.locator('[data-row="0"][data-col="0"]')).toBeFocused();
  await expect(editor.locator(':scope > p ~ [data-atom="table"] ~ p')).toHaveText("Poslije");
  await expect(editor.locator(":scope > p").first()).toHaveText("Prije");
  await page.keyboard.press("Control+z");
  await expect(table).toHaveCount(0);
  await expect(editor.locator(":scope > p")).toHaveText(["Prije", "", "Poslije"]);
});

test("arrows only change the size, Escape cancels and Enter commits", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  const table = editor.locator('[data-atom="table"]');
  await editor.locator(":scope > p").nth(1).click();
  await (await quickAction(page)).click();
  const active = grid(page).locator('[aria-pressed="true"]');
  await expect(active).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(grid(page).getByRole("status")).toHaveText("Umetni tablicu 4 × 3");
  await expect(table).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(grid(page)).toHaveCount(0);
  await expect(editor).toBeFocused();
  await (await quickAction(page)).click();
  await expect(active).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(grid(page).getByRole("status")).toHaveText("Umetni tablicu 3 × 2");
  await page.keyboard.press("Enter");
  await expect(table.locator('[data-row="2"][data-col="1"]')).toHaveCount(1);
  await expect(table.locator("[data-row]")).toHaveCount(6);
});

test("a changed selection invalidates the grid without overwriting or restoring any text", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  await editor.locator(":scope > p").nth(1).click();
  await (await quickAction(page)).click();
  await expect(grid(page)).toBeVisible();
  // Change the editor's selection without blurring the picker.
  await editor.evaluate(el => {
    const { editor } = el as unknown as { editor: { commands: { setTextSelection(range: { from: number; to: number }): void } } };
    editor.commands.setTextSelection({ from: 1, to: 6 });
  });
  await expect(grid(page)).toHaveCount(0);
  await expect(editor.locator('[data-atom="table"]')).toHaveCount(0);
  await expect(editor.locator(":scope > p")).toHaveText(["Prije", "", "Poslije"]);
  expect(await editor.evaluate(el => {
    const { editor } = el as unknown as { editor: { state: { selection: { from: number; to: number } } } };
    return [editor.state.selection.from, editor.state.selection.to];
  })).toEqual([1, 6]);
  await expect(await quickAction(page)).toBeDisabled();
});

test("a refused insertion keeps the picker focused instead of entering the previous table", async ({ page, context }) => {
  const prior = {
    type: "table", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3", header: true, stripes: false, landscape: false,
    rows: [["A", "B"], ["C", "D"]],
  };
  const { editor, stored, seen } = await openClipboardWork(page, context, [nodes[0]!, prior, nodes[1]!, nodes[2]!]);
  const before = stored();
  await editor.locator(":scope > p").nth(1).click();
  // Use the editor's own ProseMirror instance. Reject just the first document change.
  await editor.evaluate(el => {
    const { editor } = el as unknown as { editor: Editor };
    const Filter = editor.state.plugins[0]!.constructor as typeof Plugin;
    let refused = false;
    editor.registerPlugin(new Filter({
      filterTransaction(tr) {
        if (!tr.docChanged || refused) return true;
        refused = true;
        return false;
      },
    }));
  });
  await (await quickAction(page)).click();
  const active = grid(page).locator('[aria-pressed="true"]');
  await expect(active).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(grid(page).getByRole("alert")).toContainText("Tablicu nije moguće umetnuti");
  // Let the command's queued focus and the picker's recovery both run before checking focus.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(active).toBeFocused();
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(1);
  await expect(tables.locator("[data-row]")).toHaveText(["A", "B", "C", "D"]);
  expect(stored()).toBe(before);
  expect(seen).toHaveLength(0);

  await page.keyboard.press("Enter");
  await expect(grid(page)).toHaveCount(0);
  await expect(tables).toHaveCount(2);
  await expect(tables.last().locator('[data-row="0"][data-col="0"]')).toBeFocused();
});
