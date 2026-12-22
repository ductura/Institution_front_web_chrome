import { expect, test } from "./fixtures/test";
import { annotatedReplay, serveReplay, SECOND_PART } from "./fixtures/replay-annotations";

for (const width of [390, 1440]) {
  test("opens the final verified change of a saved revision at " + width, async ({ page }) => {
    const { path } = await serveReplay(page, "student", await annotatedReplay());
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path + "?iz=history&verzija=2");
    const player = page.locator("[data-rp-window]");
    await expect(player.getByLabel("Pomak kroz cijeli rad")).toHaveValue("3");
    await expect(player.locator("[data-play]")).toHaveAttribute("aria-pressed", "false");
    await expect(player.getByRole("document")).toContainText(SECOND_PART);
    await expect(player.getByRole("document")).not.toContainText("Završni vlastiti unos.");
    await page.goto(path + "?iz=history&verzija=99");
    await expect(player).toBeHidden();
    await expect(page.getByText("Odabrano mjesto nije dostupno u ovom zapisu.", { exact: false })).toBeVisible();
  });
}
