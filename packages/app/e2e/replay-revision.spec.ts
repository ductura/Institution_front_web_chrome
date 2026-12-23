import { expect, test } from "./fixtures/test";
import { annotatedReplay, serveReplay, SECOND_PART } from "./fixtures/replay-annotations";

for (const role of ["student", "teacher"] as const) {
  test("shows every submitted version to the " + role + " after the change it ends with", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay(), "valid", [1, 2, 3]);
    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto(path + "?iz=history&verzija=2");
    const player = page.locator("[data-rp-window]");
    await expect(player.locator("[data-submitted]")).toHaveCount(3);
    const versions = player.getByRole("listitem").filter({ hasText: /^Predana verzija \d$/ });
    await expect(versions).toHaveText(["Predana verzija 1", "Predana verzija 2", "Predana verzija 3"]);
  });
}

for (const width of [390, 1440]) {
  test("opens the final verified change of a saved revision at " + width, async ({ page }) => {
    const { path } = await serveReplay(page, "student", await annotatedReplay());
    await page.setViewportSize({ width, height: 844 });
    await page.goto(path + "?iz=history&verzija=2");
    const player = page.locator("[data-rp-window]");
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("3");
    await expect(player.locator("[data-play]")).toHaveAttribute("aria-pressed", "false");
    await expect(player.getByRole("document")).toContainText(SECOND_PART);
    await expect(player.getByRole("document")).not.toContainText("Završni vlastiti unos.");
    await page.goto(path + "?iz=history&verzija=99");
    await expect(player).toBeHidden();
    await expect(page.getByText("Odabrano mjesto nije dostupno u ovom zapisu.", { exact: false })).toBeVisible();
  });
}
