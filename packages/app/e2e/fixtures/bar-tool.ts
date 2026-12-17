// ED-TRAKA-GORE (Daniel 12. 12.): the one top bar is always one row and folds the row's tools (Za provjeru, Oznake,
// Traži, Prikaz, Izvezi, Naredbe ..., the editing group last) into "Više" as the width runs out. A test that needs
// such a tool takes it from the bar where it is shown, otherwise from Više, as a student would.
import { expect, type Page } from "@playwright/test";

export async function clickBarTool(page: Page, tool: string, name: RegExp): Promise<void> {
  const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`).first();
  const more = page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Više", exact: true });
  const menu = page.getByRole("menu", { name: "Više", exact: true });
  const item = menu.getByRole("menuitem", { name });
  // The bar can refit at any moment (typing, a block style change, the panel settling), so a tool moves between the
  // bar and Više: seen hidden, then back on the bar once Više is open (ZEL-WEB-1312-E2E-ED, main 8e80c655). Each try
  // looks again where the tool is now; the tool itself must still be clicked, from one place or the other.
  await expect(async () => {
    if (await menu.isVisible()) {
      if (await item.isVisible()) return await item.click({ timeout: 2000 });
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden({ timeout: 2000 });
    }
    if (await button.isVisible()) return await button.click({ timeout: 2000 });
    await more.click({ timeout: 2000 });
    await item.click({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
}
