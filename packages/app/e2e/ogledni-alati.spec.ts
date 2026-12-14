import { expect, test } from "./fixtures/test";

for (const width of [1440, 390]) {
  test(`ogledni rad · dijelovi rada i vlastito poglavlje na širini ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/aplikacija/ogledni-rad");
    const headings = page.locator("#writing h2");
    await expect(headings).toHaveCount(7, { timeout: 20_000 });
    const modal = page.locator("#modal");
    if (width === 390) {
      await page.keyboard.press("Control+k");
    } else {
      await page.locator('[data-act="insert"]').click();
    }
    await modal.locator('[data-act="part"]').click();
    await expect(page.locator("#modalHeading")).toHaveText("Struktura rada");
    await modal.locator('[data-act="chapter"]').click();
    await expect(page.locator("#modalHeading")).toHaveText("Dodaj poglavlje");
    const add = modal.locator('[data-act="addChapter"]');
    await add.click();
    await expect(modal.getByRole("alert")).toHaveText("Upiši naslov.");
    await expect(page.locator("#toast")).not.toContainText("potreban način pisanja");
    await modal.locator("#newChapter").fill("Prilog uz istraživanje");
    await modal.locator("#place").selectOption({ index: 1 });
    await add.click();
    await expect(headings).toHaveCount(8);
    await expect(headings.first()).toHaveText("Prilog uz istraživanje");
    await expect(headings.nth(1)).toHaveText("Uvod");
    await page.reload();
    await expect(headings.first()).toHaveText("Prilog uz istraživanje", { timeout: 20_000 });
    await expect(headings).toHaveCount(8);
  });
}
