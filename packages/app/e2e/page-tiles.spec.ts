import { expect, test } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { longWork, openInEditor } from "./fixtures/long-work";

for (const width of [1440, 390]) {
  test(`IDE-V10: a page thumbnail takes the student to that page at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openInEditor(page, (await longWork()).document);
    await expect(page.locator(".ductura-page-gap[data-end]").first()).toBeAttached();
    const jump = async () => {
      await clickBarTool(page, "view", /^Prikaz ›/u);
      await page.getByRole("menuitem", { name: "Idi na stranicu" }).click();
      return page.getByRole("dialog", { name: "Idi na stranicu" });
    };
    const dialog = await jump();
    const tiles = dialog.getByRole("group", { name: "Sličice stranica" }).getByRole("button");
    await expect.poll(() => tiles.count()).toBeGreaterThan(2);
    await expect(dialog.getByRole("group", { name: "Sličice stranica" })).toContainText("Razrada");
    await tiles.last().click();
    await expect(dialog).toHaveCount(0);
    const again = (await jump()).getByRole("group", { name: "Sličice stranica" }).getByRole("button");
    await expect(again.first()).not.toHaveAttribute("aria-current", "page");
  });
}
