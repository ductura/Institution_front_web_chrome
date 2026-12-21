import { expect, test } from "./fixtures/test";
import { openDraft } from "./fixtures/editor-draft";

for (const width of [320, 390, 1440]) {
  test(`teacher panel settings remain reachable without covering tabs at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openDraft(page, "teacher");
    if (width < 760) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    const settings = page.locator("[data-right-settings] button:visible");
    await expect(settings).toHaveCount(1);
    await expect(settings).toBeInViewport({ ratio: 0.99 });
    if (width < 760) {
      const tabs = page.locator('[data-right-settings="sheet"] + [role="tablist"]');
      await expect(tabs.getByRole("tab", { name: "Komentari", exact: true })).toBeVisible();
      for (const tab of await tabs.getByRole("tab").all()) {
        await expect(tab).toBeInViewport({ ratio: 0.99 });
        expect(await tab.evaluate(node => node.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
        const lines = await tab.locator("span").first().evaluate(node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getClientRects().length;
        });
        expect(lines).toBe(1);
        await tab.click({ trial: true });
      }
    }
    await settings.click();
    await expect(page.locator("[data-panel-settings]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
  });
}
