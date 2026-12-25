import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

for (const width of [320, 1280]) {
  test("student can reach a course from a unique search result at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await otvori(page, SCREENS.find(s => s.path === "/student/moji-kolegiji")!, "puno");
    const search = page.getByRole("searchbox", { name: "Traži među kolegijima" });
    await search.fill("Kolegij B");
    // The one hit is the chosen course, with the way into it.
    const row = page.locator('main li > button[id^="kolegij-"]');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Kolegij B");
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("link", { name: /^Otvori kolegij: .*Kolegij B/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test("admin can clear a course search at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await otvori(page, SCREENS.find(s => s.path === "/ustanova/kolegiji")!, "puno");
    const search = page.getByRole("searchbox", { name: "Kolegij, nastavnik ili grupa" });
    const first = page.locator('h2 [id^="kolegij-"]').first();
    await expect(first).toBeVisible();
    await search.fill("nema-takvog-kolegija");
    await expect(first).toBeHidden();
    await expect(page.getByText("Nema kolegija za taj upit.")).toBeVisible();
    await search.fill("");
    await expect(first).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test("teacher can restore a roster after an empty search at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await otvori(page, SCREENS.find(s => s.path.endsWith("/popis-studenata"))!, "puno");
    const search = page.getByRole("searchbox", { name: "Pretraži studente po imenu ili prezimenu" });
    const first = page.getByTestId("n04-student").first();
    await expect(first).toBeVisible();
    await search.fill("nema-takvog-studenta");
    await expect(first).toBeHidden();
    await search.fill("");
    await expect(first).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
