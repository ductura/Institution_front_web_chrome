// ED-POB-80: a size choice from the circle, alongside the one-click 3 × 3 table.
import type { Editor } from "@tiptap/core";
import { openClipboardWork } from "./fixtures/clipboard-work";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });
const nodes = ["Prije", "", "Poslije"].map((text, i) => ({
  type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa" + i,
  children: text ? [{ type: "text", text, marks: [] }] : [],
}));
const grid = (page: Page) => page.locator("[data-quick-table]");
const dot = (page: Page) => page.locator("[data-editor-ring] button[data-on]");
const part = (page: Page, name: string) => page.locator("[data-editor-ring]").getByRole("menuitem", { name, exact: true });

// The SVG label can already have a stable box during its staggered opening delay,
// while still invisible and inside the hub. Wait for the ring to finish unfolding
// and verify which wedge is highlighted before clicking the visible word.
async function clickPart(page: Page, name: string) {
  const item = part(page, name);
  await expect(item).toBeVisible();
  await expect.poll(() => item.evaluate(el =>
    el.closest('[role="menu"]')!.parentElement!.getAnimations({ subtree: true }).length,
  )).toBe(0);
  const word = item.locator("text");
  await word.hover();
  await expect(item).toHaveAttribute("data-hot", "true");
  await word.click();
}

async function openGrid(page: Page, editor: Locator, keys = false) {
  const lines = editor.locator(":scope > p");
  if (keys) {
    await lines.first().click();
    for (const key of ["End", "ArrowRight", "Tab"]) await page.keyboard.press(key);
    await expect(dot(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(part(page, "Naslov")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(part(page, "Svi alati")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu", { name: "Svi alati" })).toBeVisible();
    await expect(part(page, "Naslov")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(part(page, "Mreža za tablicu")).toBeFocused();
    await page.keyboard.press("Enter");
  } else {
    await lines.nth(1).click();
    await dot(page).click();
    await clickPart(page, "Svi alati");
    await expect(page.getByRole("menu", { name: "Svi alati" })).toBeVisible();
    await clickPart(page, "Mreža za tablicu");
  }
  await expect(grid(page).locator("[data-table-size] button")).toHaveCount(32);
  await expect(grid(page).locator('[aria-pressed="true"]')).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("choose two rows and four columns in the empty line, focus and undo once", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  await openGrid(page, editor);
  await grid(page).locator("[data-table-size] button").nth(11).click();
  const table = editor.locator('[data-atom="table"]');
  await expect(table.locator("[data-row]")).toHaveCount(8);
  await expect(table.locator('[data-row="1"][data-col="3"]')).toHaveCount(1);
  await expect(table.locator('[data-row="0"][data-col="0"]')).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(table).toHaveCount(0);
  await expect(editor.locator(":scope > p")).toHaveText(["Prije", "", "Poslije"]);
});

test("cancel the keyboard grid, then select four rows from the keyboard", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  await openGrid(page, editor, true);
  await page.keyboard.press("Escape");
  await expect(grid(page)).toBeHidden();
  await expect(editor).toBeFocused();
  await expect(editor.locator(":scope > p")).toHaveText(["Prije", "", "Poslije"]);
  await openGrid(page, editor, true);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(editor.locator('[data-atom="table"] [data-row]')).toHaveCount(12);
});

test("moving away removes the ring grid without restoring an old position", async ({ page, context }) => {
  const { editor } = await openClipboardWork(page, context, nodes);
  await openGrid(page, editor);
  await editor.evaluate(el => (el as unknown as { editor: Editor }).editor.commands.setTextSelection(2));
  await expect(grid(page)).toBeHidden();
  await expect(editor.locator('[data-atom="table"]')).toHaveCount(0);
  expect(await editor.evaluate(el => (el as unknown as { editor: Editor }).editor.state.selection.from)).toBe(2);
});
