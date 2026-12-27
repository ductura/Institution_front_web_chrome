// IDE-P6: at 200% browser zoom a 1280 × 960 desktop exposes 640 × 480 CSS pixels,
// with two device pixels per CSS pixel. Model both changes, keeping desktop input.
// Pinch zoom and the editor's page-width setting do not reflow the browser viewport.
import { openDraft } from "./fixtures/editor-draft";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 2, isMobile: false });

test("200% desktop zoom: typing and undo need no horizontal scrolling", async ({ page }) => {
  const { editor } = await openDraft(page);
  const stage = page.locator("[data-work-scroll]");
  await expect(stage).toBeVisible();

  const checkWidth = async () => {
    await expect.poll(() => editor.evaluate((field) => {
      const room = field.closest("[data-work-scroll]")!;
      const boxes = [document.documentElement, room, field];
      const rect = field.getBoundingClientRect();
      return Math.max(...boxes.map((el) => el.scrollWidth - el.clientWidth),
        ...boxes.map((el) => Math.abs(el.scrollLeft)), -rect.left, rect.right - window.innerWidth);
    })).toBeLessThanOrEqual(1);
  };

  await checkWidth();
  await editor.focus();
  await page.keyboard.press("Control+Home");
  const sentence = "Kiša u malom školskom vrtu. ".repeat(6);
  await page.keyboard.insertText(sentence);
  await expect(editor).toContainText(sentence.trim());
  await checkWidth();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText(sentence.trim());
  await checkWidth();
});
