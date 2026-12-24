import { expect, test } from "@playwright/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { otvori } from "./viz/otvori";

for (const width of [320, 1440]) {
  test("teacher reader typography at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await otvori(page, { name: "nastavnik: rad studenta", role: "teacher", path: `/nastavnik/rad/${PREDANI_RAD}?prikaz=mentorski` }, "puno");
    const paragraph = page.locator("p[data-node-id]").first();
    await expect(paragraph).toBeVisible();
    const text = await paragraph.textContent();
    await page.getByRole("button", { name: "Izgled lista i sučelja" }).click();
    const dialog = page.getByRole("dialog", { name: "Prikaz rada" });
    await dialog.getByLabel("Pismo za čitanje").selectOption("Instrument");
    await dialog.getByLabel("Prored na zaslonu").selectOption("1.85");
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    const check = async () => {
      await expect(paragraph).toHaveCSS("font-family", /Instrument/);
      expect(await paragraph.evaluate(el => {
        const style = getComputedStyle(el);
        return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
      })).toBeCloseTo(1.85, 2);
      expect(await paragraph.textContent()).toBe(text);
    };
    await check();
    await page.reload();
    await check();
  });
}
