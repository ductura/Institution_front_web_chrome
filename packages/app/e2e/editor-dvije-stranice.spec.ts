// ED-POB-70: two sheets side by side, read-only. Entering and leaving keeps the cursor and what was just typed. Invented text.
import { axe } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { expect, test, type Page } from "./fixtures/test";

const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const openTwoPages = async (page: Page) => {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Dvije stranice" }).click();
};

test("two pages are a read-only view; typing goes on where it stopped", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { editor } = await openDraft(page);
  await expect(page.locator("article[data-pages]")).toBeVisible();
  const first = editor.locator(":scope > p").first();
  await first.click();
  await page.keyboard.press("End");
  // Enough lines for a second page.
  for (let i = 0; i < 70; i++) await page.keyboard.press("Enter");
  await page.keyboard.type("Zadnji ogledni redak.");
  await expect(editor.locator(".ductura-page-gap").first()).toBeVisible();

  await openTwoPages(page);
  const view = page.getByRole("dialog", { name: "Dvije stranice", exact: true });
  await expect(view).toBeVisible();
  const second = view.getByRole("button", { name: "Stranica 2", exact: true });
  await expect(second).toBeVisible();
  const boxes = [await view.getByRole("button", { name: "Stranica 1", exact: true }).boundingBox(), await second.boundingBox()];
  expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(2);
  expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(1440);
  await expect(view.locator("[contenteditable]")).toHaveCount(0);
  await expect(view.getByText("Zadnji ogledni redak.").first()).toBeAttached();
  // The copy is laid out as the live sheet is: no ground between two pages shows inside a page.
  await expect(view.locator("figure > div > main").nth(1)).toBeAttached();
  const inside = await view.evaluate((d) => [...d.querySelectorAll("figure > div > main")].flatMap((w) => {
    const box = w.getBoundingClientRect();
    return [...w.querySelectorAll(".ductura-page-gap__g")].map((g) => g.getBoundingClientRect())
      .filter((g) => g.height > 0 && g.top < box.bottom - 2 && g.bottom > box.top + 2).length;
  }));
  expect(inside.length).toBeGreaterThan(1);
  expect(inside.filter(Boolean)).toEqual([]);
  await page.keyboard.type("ne");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dvije-stranice.png` });
  await axe(page, info, "two-pages");

  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await page.keyboard.type(" I dalje.");
  await expect(editor).toContainText("Zadnji ogledni redak. I dalje.");

  // A click on a page is what moves the cursor.
  await openTwoPages(page);
  await view.getByRole("button", { name: "Stranica 1", exact: true }).click({ position: { x: 200, y: 100 } });
  await expect(view).toBeHidden();
  await expect(editor).toBeFocused();
});
