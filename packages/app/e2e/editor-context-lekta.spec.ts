import { setTheme } from "./a11y/check";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

const shots = process.env.SNIMKE_DIR;

for (const theme of ["light", "dark"] as const) {
  test(`ED-POB-12: the right-click menu repairs a finding, and undo brings the text back in ${theme}`, async ({ page, context }) => {
    await page.addInitScript(value => localStorage.setItem("ductus.sheetTheme", value), theme);
    const { editor } = await openClipboardWork(page, context, [
      { type: "paragraph" as const, id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", children: [{ type: "text" as const, text: "Ovo je  tekst.", marks: [] }] },
    ]);
    await setTheme(page, theme);
    const line = editor.locator(":scope > p").first();
    const fix = page.getByRole("menuitem", { name: /^Popravi:/u });
    for (const width of [1440, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      // The sheet refits a moment after a resize; scrolling before that leaves the page shifted sideways.
      if (width === 390) await expect.poll(() => line.evaluate(el => {
        const stage = el.closest("main")!;
        return stage.scrollWidth - stage.clientWidth;
      })).toBeLessThanOrEqual(0);
      await line.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const left = (await line.boundingBox())!.x;
      // The finding is the double space: aim the pointer at it.
      const point = await line.evaluate(el => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const at = node.textContent?.indexOf("  ") ?? -1;
          if (at < 0) continue;
          const range = document.createRange();
          range.setStart(node, at);
          range.setEnd(node, at + 2);
          const box = range.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        }
        return null;
      });
      expect(point).not.toBeNull();
      await page.mouse.click(point!.x, point!.y, { button: "right" });
      await expect(fix).toBeVisible();
      // Opening the menu must not move the sheet, and the text keeps its margin from the screen's edge.
      expect((await line.boundingBox())!.x).toBeCloseTo(left, 0);
      expect(left).toBeGreaterThanOrEqual(16);
      if (shots) await page.screenshot({ path: `${shots}/izbornik-${width}-${theme}.png` });
      if (width !== 1440) await page.keyboard.press("Escape");
      else {
        await fix.click();
        await expect.poll(() => line.textContent()).toBe("Ovo je tekst.");
        await page.keyboard.press("Control+z");
        await expect.poll(() => line.textContent()).toBe("Ovo je  tekst.");
      }
      await expect(fix).toBeHidden();
    }
  });
}
