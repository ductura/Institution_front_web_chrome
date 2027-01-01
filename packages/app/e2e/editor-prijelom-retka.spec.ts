// ED-POB-101: Shift+Enter makes a new line inside the paragraph, and the work keeps it through saving and opening again.
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

const ID = "eeeeeeee-eeee-4eee-8eee-000000000001";

test("Shift+Enter breaks the line, not the paragraph, and it is still there after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openClipboardWork(page, page.context(), [{ type: "paragraph", id: ID, children: [{ type: "text", text: "Prvi redak", marks: [] }] }]);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const paragraphs = editor.locator("p");
  await paragraphs.first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Drugi redak istog odlomka");
  await expect(paragraphs).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Novi odlomak");
  await expect(paragraphs).toHaveCount(2);
  if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/prijelom-1440.png` });
  await expect(page.getByText("Spremljeno", { exact: false }).first()).toBeVisible();
  await page.reload();
  await expect(paragraphs).toHaveCount(2);
  await expect(paragraphs.first().locator("br:not(.ProseMirror-trailingBreak)")).toHaveCount(1);
  await expect(paragraphs.first()).toHaveText("Prvi redakDrugi redak istog odlomka");
  // The break parts "redak" from "Drugi": eight words, not seven.
  await expect(page.getByText("8 riječi u radu")).toBeAttached();
  if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/prijelom-opet-1440.png` });
});
