import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

const gold = "rgb(222, 193, 138)";
for (const width of [320, 1440]) {
  test("teacher search and copy accents at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 680 : 960 });
    await otvori(page, SCREENS.find(s => s.role === "teacher" && s.path.endsWith("/uredi"))!, "puno");
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", { name: "Pretraga" });
    await expect(search.getByRole("combobox")).toHaveCSS("border-bottom-color", gold);
    await expect(search.getByRole("option", { selected: true })).toHaveCSS("box-shadow", /rgb\(222, 193, 138\)/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Dupliciraj zadatak" }).click();
    const copy = page.getByRole("dialog", { name: "Dupliciraj zadatak" });
    await expect(copy.getByText("Upute i postavke")).toHaveCSS("color", gold);
    await copy.getByRole("combobox").selectOption({ index: 1 });
    const create = copy.getByRole("button", { name: "Stvori kopiju" });
    await expect(create).toBeEnabled();
    await expect(create).toHaveCSS("background-color", gold);
    expect(await copy.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
