// ED-POB-115: colours belong to the work, their temporary names to this opening only.
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

const gold = "#f2d24b", blue = "#b5d5f2";
const marked = (text: string, color: string) => ({ type: "text", text, marks: [{ type: "highlight", color }] });
const nodes = [
  { type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", children: [
    { type: "text", text: "Vrt ", marks: [] }, marked("prvi", gold), { type: "text", text: " ", marks: [] }, marked("drugi", blue),
  ] },
  { type: "paragraph", id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", children: [marked("treći", gold)] },
];

for (const width of [1440, 400]) {
  test("name markers and jump in both directions at " + width + " px", async ({ page, context }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const { editor, reopen, stored } = await openClipboardWork(page, context, nodes);
    const original = stored();
    const colours = () => editor.locator("mark").evaluateAll(els => els.map(el => [el.textContent, getComputedStyle(el).backgroundColor]));
    const before = await colours();
    expect(before).toHaveLength(3);
    const menu = page.getByRole("dialog", { name: "Oznake", exact: true });
    const open = async () => {
      await clickBarTool(page, "marks", /^Oznake\b/u);
      await expect(menu.getByText("Nazivi vrijede samo dok je ovaj rad otvoren.")).toBeVisible();
    };
    const name = menu.getByRole("textbox", { name: "Naziv boje" });
    const colour = menu.getByRole("combobox", { name: "Boja markera" });
    const jump = async (direction: string, word: string) => {
      await menu.getByRole("button", { name: direction, exact: true }).press("Enter");
      await expect(menu).toBeHidden();
      await expect(editor).toBeFocused();
      await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(word);
    };
    await editor.focus();
    await page.keyboard.press("Control+Home");
    await open();
    await colour.selectOption(gold);
    await name.fill("Provjeriti");
    await expect(colour.locator("option:checked")).toHaveText("Provjeriti (2)");
    await jump("Sljedeće", "prvi");
    await open();
    await expect(name).toHaveValue("Provjeriti");
    await jump("Prethodno", "treći");
    await open();
    await colour.selectOption(blue);
    await expect(name).toHaveValue("");
    await jump("Sljedeće", "drugi");
    expect(await colours()).toEqual(before);
    expect(stored()).toBe(original);
    await reopen();
    await open();
    await colour.selectOption(gold);
    await expect(name).toHaveValue("");
  });
}
