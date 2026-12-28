// ED-POB-133: type the real space and inspect what the signed commit records.
import { clickBarTool } from "./fixtures/bar-tool";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

async function replacements(page: Page) {
  await clickBarTool(page, "insert", /^Umetni/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Vlastite fraze/u }).click();
  const dialog = page.getByRole("dialog", { name: "Vlastite fraze" });
  await dialog.getByText("Automatske zamjene", { exact: true }).click();
  return dialog;
}

test("a personal shortcut survives reopening, expands as an insertion and can be edited and removed", async ({ page, context }) => {
  test.slow(); // Two visits to the work and a signed commit before undo.
  const work = await openClipboardWork(page, context, [{
    type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", children: [{ type: "text", text: "Početak.", marks: [] }],
  }, {
    type: "paragraph", id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", children: [],
  }]);
  const line = work.editor.locator(":scope > p").last();
  const phrase = "Na primjeru knjižnice.";
  const changed = "Na primjeru kazališta.";
  await work.toEnd();
  const dialog = await replacements(page);
  const row = dialog.locator("[data-expansion]");
  const text = dialog.getByLabel("Umetni tekst", { exact: true });
  await dialog.getByLabel("Kratica", { exact: true }).fill("npk");
  await text.fill(phrase);
  await dialog.getByRole("button", { name: "Dodaj zamjenu" }).click();
  await expect(row).toContainText(phrase);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await work.reopen();
  await work.toEnd();
  await page.keyboard.type("npk");
  await expect(line).toHaveText("npk");
  await page.keyboard.press("Space");
  await expect(line).toHaveText(phrase);
  await expect.poll(() => work.seen.filter(event => event.json.includes(phrase)).map(event => event.source),
    { timeout: 30_000 }).toEqual(["unattributed"]);
  await page.keyboard.press("Control+z");
  await expect(line).toHaveText("npk");
  await page.keyboard.press("Control+Shift+z");
  await expect(line).toHaveText(phrase);

  await replacements(page);
  await dialog.getByRole("button", { name: "Uredi npk" }).click();
  await expect(text).toHaveValue(phrase);
  await text.fill(changed);
  await dialog.getByRole("button", { name: "Spremi zamjenu" }).click();
  await expect(row).toContainText(changed);
  await page.keyboard.press("Escape");
  await work.toEnd();
  await page.keyboard.type("npk ");
  await expect(line).toHaveText(phrase + " " + changed);

  await replacements(page);
  await dialog.getByRole("button", { name: "Ukloni npk" }).click();
  await expect(row).toHaveCount(0);
  await page.keyboard.press("Escape");
  await work.toEnd();
  await page.keyboard.type("npk ");
  await expect(line).toHaveText(phrase + " " + changed + " npk");
});
