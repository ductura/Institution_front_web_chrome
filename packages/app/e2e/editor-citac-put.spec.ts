// ED-POB-07: what a machine can check of the screen reader pass (open a work, write, comment): names, roles,
// announcements and focus order. The pass with NVDA and VoiceOver stays a person's (a11y/RUCNA-PROVJERA.md, 6).
// The submission window is checked in editor-predaja-dokaz.spec.ts. Every value is invented.
import { hiddenFocus } from "./a11y/check";
import { openDraft } from "./fixtures/editor-draft";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 } });

test("an opened work has a named text field, a named toolbar and no hidden or unnamed tab stop", async ({ page }) => {
  await openDraft(page);
  await expect(page.getByRole("main").first()).toBeVisible();
  const text = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(text).toHaveRole("textbox");
  await expect(text).toHaveAccessibleName(/\S/);
  await expect(page.getByRole("toolbar").first()).toHaveAccessibleName(/\S/);

  expect(await hiddenFocus(page)).toEqual([]);
  for (let stop = 0; stop < 25; stop += 1) {
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    if (await focused.count()) await expect(focused, `tab stop ${stop + 1}`).toHaveAccessibleName(/\S/);
  }
});

test("writing keeps a live status region, and a comment takes and gives back the focus", async ({ page }) => {
  await openDraft(page);
  const text = page.locator('.ProseMirror[contenteditable="true"]').first();
  await text.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledna tvrdnja");
  await expect(page.getByRole("status").first()).toBeAttached();
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await expect.poll(() => page.evaluate(() => String(getSelection()).trim())).toBe("tvrdnja");
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

  await page.keyboard.press("Control+Alt+m");
  const dialog = page.getByRole("dialog", { name: "Novi komentar" });
  await expect(dialog.getByRole("textbox", { name: "Tekst komentara" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});
