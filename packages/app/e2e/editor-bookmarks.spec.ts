import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const work = SCREENS.find((screen) => screen.name === "student: rad")!;

for (const width of [1440, 400]) {
  test.describe(`Oznake at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("marks a paragraph, shows it on return, and removes the ribbon", async ({ page }) => {
      await otvori(page, work, "puno");
      await skipGuide(page);
      const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
      const text = "Označeni izmišljeni odlomak.";
      await sheet.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText(text);
      const paragraph = sheet.locator("p").filter({ hasText: text });
      await expect(paragraph).toBeVisible();
      const tool = page.locator('button[data-tool="marks"]');
      const menu = page.getByRole("dialog", { name: "Oznake", exact: true });
      const openMenu = async () => {
        if (!(await tool.isVisible())) {
          await page.getByRole("toolbar", { name: "Oblikovanje teksta" })
            .getByRole("button", { name: "Više", exact: true }).click();
        }
        await tool.click();
      };

      await openMenu();
      await menu.getByRole("button", { name: /Označi ovaj odlomak/ }).click();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "saved");

      await openMenu();
      const row = menu.getByRole("listitem").filter({ hasText: text });
      await row.getByRole("button", { name: new RegExp(text) }).click();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "jump");
      await expect(sheet).toBeFocused();
      await expect(paragraph).toHaveAttribute("data-work-bookmark", "saved");

      await openMenu();
      await row.getByRole("button", { name: "Ukloni oznaku" }).click();
      await expect(paragraph).not.toHaveAttribute("data-work-bookmark");
      await expect(menu).toHaveCount(0);
    });
  });
}
