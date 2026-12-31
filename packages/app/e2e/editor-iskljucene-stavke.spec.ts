// IDE-R20: an entry of the writing menus that is off says why, beside it. All text is invented.
import { otvori } from "./viz/otvori";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";

test("the entries of Uredi and Umetni that are off say why", async ({ page }, info) => {
  await otvori(page, SCREENS.find(({ name }) => name === "student: rad")!, "puno");
  await skipGuide(page);
  await page.locator('.ProseMirror[contenteditable="true"] p').first().click();

  await clickBarTool(page, "convert", /^Uredi\b/u);
  const menu = page.getByRole("menu", { name: "Uredi" });
  await expect(menu.getByRole("menuitem", { name: /Odloži.*Najprije označite tekst\./u })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("uredi.png") });
  await page.keyboard.press("Escape");

  await clickBarTool(page, "insert", /^Umetni\b/u);
  const off = page.getByRole("dialog", { name: "Umetni", exact: true }).locator("[data-insert]:disabled");
  await expect(off.first()).toBeVisible();
  for (const entry of await off.all()) await expect(entry.locator("small")).not.toBeEmpty();
  await page.screenshot({ path: info.outputPath("umetni.png") });
});
