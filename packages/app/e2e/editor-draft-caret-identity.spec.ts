import { expect, test } from "./fixtures/test";
import { openDraft } from "./fixtures/editor-draft";

const draft = "LijeviDesni";
const inserted = "LijeviSREDINADesni";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("student resumes typing at the same caret after rotation and opening mentor comments", async ({ page }) => {
  const { editor, url, submissions } = await openDraft(page, "student");
  const dock = page.locator('[data-student-dock=""]');
  await dock.locator('[data-dock="write"]').tap();
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText(draft);
  const paragraph = editor.locator("p").filter({ hasText: /^LijeviDesni$/u });
  await expect(paragraph).toHaveCount(1);
  for (const _ of "Desni") await page.keyboard.press("ArrowLeft");
  const prefixAtCaret = () => paragraph.evaluate(node => {
    const selection = getSelection();
    const anchor = selection?.anchorNode;
    if (!selection?.rangeCount || !selection.isCollapsed || !anchor || !node.contains(anchor)) return null;
    const prefix = document.createRange();
    prefix.selectNodeContents(node);
    prefix.setEnd(anchor, selection.anchorOffset);
    return prefix.toString();
  });
  await expect.poll(prefixAtCaret).toBe("Lijevi");

  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.evaluate(() => matchMedia("(orientation: landscape)").matches)).toBe(true);
  await expect.poll(prefixAtCaret).toBe("Lijevi");
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(() => page.evaluate(() => matchMedia("(orientation: portrait)").matches)).toBe(true);
  await expect.poll(prefixAtCaret).toBe("Lijevi");

  // With a collapsed caret the typing dock offers the keyboard dismiss button, not Mentor.
  await dock.getByRole("button", { name: "Spusti tipkovnicu", exact: true }).tap();
  await expect(editor).not.toBeFocused();
  await dock.locator('[data-dock="mentor"]').tap();
  const sheet = page.locator('dialog[data-drawer-side="right"][open]');
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-student-dock="sheet"] [data-dock="write"]').tap();
  await expect(sheet).toBeHidden();
  await expect(editor).toBeFocused();
  await expect.poll(prefixAtCaret).toBe("Lijevi");
  await page.keyboard.insertText("SREDINA");
  await expect(editor.getByText(inserted, { exact: true })).toHaveCount(1);
  await expect(paragraph).toHaveCount(0);
  await expect(page).toHaveURL(url);
  expect(submissions).toEqual([]);
});
