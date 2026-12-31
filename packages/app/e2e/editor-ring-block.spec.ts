import { setTheme } from "./a11y/check";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

const paragraph = (id: string, text: string) => ({ type: "paragraph" as const, id, children: [{ type: "text" as const, text, marks: [] }] });
const shots = process.env.SNIMKE_DIR;

for (const theme of ["light", "dark"] as const) {
  test(`ED-POB-77: a block's ring opens from its handle and by the keys in ${theme}`, async ({ page, context }) => {
    await page.addInitScript(value => localStorage.setItem("ductus.sheetTheme", value), theme);
    const { editor } = await openClipboardWork(page, context, [
      paragraph("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Mlin radi uz potok."),
      paragraph("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Voda pokreće kolo."),
    ]);
    await setTheme(page, theme);
    const first = editor.locator(":scope > p").first();
    // Scrolling hides the grip: finish it before the pointer comes.
    await first.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const grip = page.locator("[data-block-handle]");
    await expect(async () => {
      await page.mouse.move(1, 1);
      await first.hover({ position: { x: 8, y: 10 } });
      await expect(grip).toBeVisible({ timeout: 1000 });
    }).toPass();
    await grip.click();
    const ring = page.locator("[data-editor-ring] [role=menu]");
    await expect(ring).toBeVisible();
    await expect(ring.getByRole("menuitem", { name: "Udvostruči" })).toBeVisible();
    if (shots) await page.screenshot({ path: `${shots}/rucka-1440-${theme}.png` });
    await page.keyboard.press("Escape");
    await expect(ring).toBeHidden();
    await expect(editor.locator(":scope > p")).toHaveText(["Mlin radi uz potok.", "Voda pokreće kolo."]);

    for (const width of [820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      // The sheet refits a moment after a resize; a ring opened before that is placed for the old width.
      if (width === 390) await expect.poll(() => first.evaluate(el => {
        const stage = el.closest("main")!;
        return stage.scrollWidth - stage.clientWidth;
      })).toBeLessThanOrEqual(0);
      await first.click();
      await page.keyboard.press("Control+Alt+Enter");
      await expect(ring).toBeVisible();
      // The whole ring stands in the window and above the phone's bottom bar, once it has unfolded.
      const floor = await page.locator("[data-work-scroll]").evaluate(el => Math.min(el.getBoundingClientRect().bottom, innerHeight));
      await expect(async () => {
        const box = (await ring.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(floor);
      }).toPass({ timeout: 3000 });
      if (shots) await page.screenshot({ path: `${shots}/tipke-${width}-${theme}.png` });
      await page.keyboard.press("Escape");
      await expect(ring).toBeHidden();
    }
  });
}

test("ED-POB-78: the ring of a block shows what its tool would do, and one undo takes the tool back", async ({ page, context }) => {
  const texts = ["Mlin radi uz potok.", "Voda pokreće kolo."];
  const { editor } = await openClipboardWork(page, context, [
    paragraph("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", texts[0]!),
    paragraph("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", texts[1]!),
  ]);
  const lines = editor.locator(":scope > p");
  const ring = page.locator("[data-editor-ring] [role=menu]");
  const open = async () => {
    await lines.first().click();
    await page.keyboard.press("Control+Alt+Enter");
    await expect(ring).toBeVisible();
  };
  await open();
  await ring.getByRole("menuitem", { name: "Ukloni blok" }).hover();
  await expect(editor.locator(".ring-gone")).toHaveText(texts[0]!);
  if (shots) await page.screenshot({ path: `${shots}/pretpregled-ukloni-1440.png` });
  await ring.getByRole("menuitem", { name: "Udvostruči" }).hover();
  await expect(editor.locator(".ring-copy")).toHaveText(texts[0]!);
  if (shots) await page.screenshot({ path: `${shots}/pretpregled-udvostruci-1440.png` });
  await page.keyboard.press("Escape");
  await expect(ring).toBeHidden();
  await expect(editor.locator(".ring-copy, .ring-gone, .ring-moved")).toHaveCount(0);
  await expect(lines).toHaveText(texts);

  await open();
  await ring.getByRole("menuitem", { name: "Dolje" }).click();
  await expect(lines).toHaveText([texts[1]!, texts[0]!]);
  await page.keyboard.press("Control+z");
  await expect(lines).toHaveText(texts);
});
