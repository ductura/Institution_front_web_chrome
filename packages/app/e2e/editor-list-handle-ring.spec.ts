// ED-POB-77.a: a click on the handle of a list item says so and opens the ring for that item; Escape closes it.
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

const item = (n: number) => ({
  type: "orderedItem" as const, id: `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`,
  children: [{ type: "text" as const, text: `Korak ${n}`, marks: [] }],
});

test("a click on the handle of a list item opens its ring and leaves the list as it was", async ({ page }) => {
  const { editor } = await openClipboardWork(page, page.context(), [item(1), item(2)]);
  const rows = editor.locator("p.ordered-item");
  const grip = page.locator("[data-block-handle]");
  const ring = page.locator("[data-editor-ring] [role=menu]");

  await rows.first().click();
  await expect(async () => {
    await page.mouse.move(1, 1);
    await rows.first().hover();
    await expect(grip).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(grip).toHaveAttribute("title", /Klik otvara alate\./);
  await grip.click();
  await expect(ring.getByRole("menuitem", { name: "Udvostruči" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("Korak 1");
  await page.keyboard.press("Escape");
  await expect(ring).toBeHidden();
  await expect(rows).toHaveText(["Korak 1", "Korak 2"]);
});
