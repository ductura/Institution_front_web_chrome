// A long work (B, 25. 12. 2026.): with more sessions than columns, a column is a day, a week or a month, and its sessions open in
// a window. Nothing is lost by putting them together, and one huge session does not press the others flat. All of it is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { manyPlans } from "./fixtures/work-overview";
import { openOverview } from "./fixtures/work-overview-page";

for (const [count, days] of [[50, 90], [500, 175]] as const) for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`${count} sessions are shown by period (${width} px)`, async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    const began = Date.now();
    const region = await openOverview(page, manyPlans(count, days));
    info.annotations.push({ type: "ms", description: String(Date.now() - began) });
    const chart = region.getByRole("group", { name: /^Pisanje po (tjednima|mjesecima)$/ });
    const columns = chart.getByRole("button");
    expect(await columns.count()).toBeLessThanOrEqual(width === 390 ? 13 : 26);
    expect(await chart.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await settle(page);
      await page.screenshot({ path: info.outputPath(`puno-${count}-${width}-${theme}.png`), fullPage: true });
      await axe(page, info, `puno-${count}-${width}-${theme}`);
    }
    const full = columns.and(page.locator(":enabled")).nth(1);
    await full.click();
    const window = page.getByRole("dialog");
    await expect(window.getByRole("group", { name: "Sesije pisanja" })).toBeVisible();
    await window.getByRole("group", { name: "Sesije pisanja" }).getByRole("button").nth(1).click();
    await expect(window.getByRole("link", { name: "Pokreni ovu sesiju" })).toHaveAttribute("href", /promjena=\d+/);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await settle(page);
      await page.screenshot({ path: info.outputPath(`prozor-${count}-${width}-${theme}.png`) });
      await axe(page, info, `prozor-${count}-${width}-${theme}`);
    }
    // Any session by its number.
    await window.getByLabel("Broj sesije").fill(String(count - 2));
    await window.getByRole("button", { name: "Otvori" }).click();
    await expect(window.getByRole("heading", { name: `Sesija ${count - 2} od ${count}` })).toBeVisible();
    await window.getByLabel("Broj sesije").fill(String(count + 1));
    await window.getByRole("button", { name: "Otvori" }).click();
    await expect(window.getByRole("alert")).toHaveText(`Rad ima sesije od 1 do ${count}.`);
    await window.getByRole("button", { name: "Prethodno razdoblje" }).click();
    await window.getByRole("checkbox", { name: "Samo s umetkom, uvozom ili AI pomoćnikom" }).check();
  });
}
