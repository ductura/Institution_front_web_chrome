import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

const skyBlue = "rgb(85, 172, 255)";
for (const width of [320, 1440]) {
  test("teacher search and copy accents at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 680 : 960 });
    await otvori(page, SCREENS.find(s => s.role === "teacher" && s.path.endsWith("/uredi"))!, "puno");
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", { name: "Pretraga" });
    await expect(search.getByRole("combobox")).toHaveCSS("border-bottom-color", skyBlue);
    // The chosen row now carries the Sky Blue arrow and a bold name, with no stripe at its edge.
    const chosen = search.getByRole("option", { selected: true });
    await expect(chosen).toBeVisible();
    await expect(chosen).toHaveCSS("box-shadow", "none");
    await expect(chosen.locator(":scope > span")).toHaveCSS("font-weight", "600");
    const arrow = { pseudo: "after" } as const;
    await expect(chosen).toHaveCSS("background-color", skyBlue, arrow);
    await expect(chosen).toHaveCSS("content", '""', arrow);
    await expect(chosen).toHaveCSS("visibility", "visible", arrow);
    await expect(chosen).toHaveCSS("opacity", "1", arrow);
    await expect(chosen).toHaveCSS("width", "16px", arrow);
    await expect(chosen).toHaveCSS("height", "16px", arrow);
    await expect(chosen).toHaveCSS("clip-path", "polygon(3px 7.25px, 11.15px 7.25px, 8.45px 4.55px, 9.5px 3.5px, 14px 8px, 9.5px 12.5px, 8.45px 11.45px, 11.15px 8.75px, 3px 8.75px)", arrow);

    const first = search.getByRole("option").first();
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(first).toHaveAttribute("aria-selected", "false");
    await expect(first).toHaveCSS("content", "none", arrow);
    await expect(chosen).toHaveCSS("background-color", skyBlue, arrow);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Dupliciraj zadatak" }).click();
    const copy = page.getByRole("dialog", { name: "Dupliciraj zadatak" });
    await expect(copy.getByText("Upute i postavke")).toHaveCSS("color", skyBlue);
    await copy.getByRole("combobox").selectOption({ index: 1 });
    const create = copy.getByRole("button", { name: "Stvori kopiju" });
    await expect(create).toBeEnabled();
    await expect(create).toHaveCSS("background-color", skyBlue);
    expect(await copy.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
}
