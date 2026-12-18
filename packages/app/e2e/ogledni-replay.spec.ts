import { expect, test } from "./fixtures/test";

for (const width of [390, 1440]) {
  test("ogledni rad · ručni izbor verzije zaustavlja reprodukciju na širini " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/aplikacija/ogledni-rad");
    await expect(page.locator("#writing")).toContainText("Uvod", { timeout: 20_000 });
    await page.locator('button[data-act="role"]:visible').first().click();
    await page.locator('button[data-act="history"][aria-label="Verzije rada"]').click();
    const modal = page.locator("#modal");
    await modal.locator('[data-act="replay"]').click();
    const frame = modal.locator("#replayVersions h3");
    const play = modal.locator('[data-act="play"]');
    await expect(frame).toContainText("V1");
    await play.click();
    await expect(play).toHaveText("Ponovi", { timeout: 8_000 });
    await expect(frame).toContainText("V3");
    await modal.locator('[data-act="previous"]').click();
    await expect(frame).toContainText("V2");
    await expect(play).toHaveText("Nastavi");
    await play.click();
    await expect(play).toHaveText("Pauza");
    await page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); });
    await expect(play).toHaveText("Nastavi");
    await expect(frame).toContainText("V2");
    await play.click();
    await expect(play).toHaveText("Pauza");
    await modal.locator('[data-act="previous"]').click();
    await expect(frame).toContainText("V1");
    await expect(play).toHaveText("Pokreni");
  });
}
