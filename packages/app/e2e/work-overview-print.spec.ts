import { writeFileSync } from "node:fs";

import { expect, test } from "./fixtures/test";
import { axe } from "./a11y/check";
import { manyChapters, manyPlans } from "./fixtures/work-overview";
import { openOverview } from "./fixtures/work-overview-page";

for (const [name, plans, chapters] of [["11", undefined, undefined], ["50", manyPlans(50, 90), undefined], ["50-24", manyPlans(50, 90), manyChapters(24)]] as const) {
  test(`the summary prints on one light sheet of A4 (${name})`, async ({ page }, info) => {
    await page.addInitScript(() => { window.print = () => { document.documentElement.dataset.printed = "true"; }; });
    await page.setViewportSize({ width: 1440, height: 900 });
    await openOverview(page, plans, chapters);
    await expect(page.getByRole("list", { name: "Pokazatelji rada" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Odakle je tekst" }).getByRole("listitem").first()).toBeVisible();
    const button = page.getByRole("button", { name: "Ispiši na jednu stranicu" });
    await button.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`gumb-${name}.png`) });
    await axe(page, info, `ispis-${name}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await button.scrollIntoViewIfNeeded();
    const [print, all] = [(await button.boundingBox())!, (await page.locator("summary", { hasText: "Svi podaci" }).boundingBox())!];
    expect(print.y + print.height).toBeLessThanOrEqual(all.y);
    await page.screenshot({ path: info.outputPath(`gumb-${name}-390.png`) });
    await page.setViewportSize({ width: 1440, height: 900 });
    await button.click();
    await expect(page.locator("html")).toHaveAttribute("data-printed", "true");

    const theme = await page.locator("html").getAttribute("data-theme");
    const during = page.evaluate(() => new Promise((done) => {
      window.addEventListener("beforeprint", () => queueMicrotask(() => done(document.documentElement.dataset.theme)), { once: true });
    }));
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    writeFileSync(info.outputPath(`ispis-${name}.pdf`), pdf);
    expect(await during).toBe("light");
    expect(await page.locator("html").getAttribute("data-theme")).toBe(theme);
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  });
}
