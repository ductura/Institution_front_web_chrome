// ED-POB-120: the student writes a term and, after Enter, its description.
import { expect, test } from "./fixtures/test";
import { openWork } from "./fixtures/list-work";

for (const width of [1440, 390]) {
  test(`a term is followed by its description at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    const term = editor.locator("p", { hasText: "Prvi korak" });
    await term.click();
    await page.locator('[data-student-tools] button[data-toolbar-action="block"]:visible').click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Popis pojmova").selectOption({ label: "Pojam" });
    await dialog.getByRole("button", { name: "Primijeni" }).click();
    await expect(dialog).toBeHidden();
    await expect(term).toHaveCSS("font-weight", "700");
    await term.click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Opis uz pojam.");
    const description = editor.locator('p[data-definition="description"]');
    await expect(description).toHaveText("Opis uz pojam.");
    await expect(description).not.toHaveCSS("padding-left", "0px");
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/pojmovi-${width}.png`, animations: "disabled" });
  });
}
