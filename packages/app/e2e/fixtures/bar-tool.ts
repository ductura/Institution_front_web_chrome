// ED-TRAKA-GORE (Daniel 12. 12.): the one top bar is always one row and folds the row's tools (Za provjeru, Oznake,
// Traži, Prikaz, Izvezi, Naredbe ..., the editing group last) into "Više" as the width runs out. A test that needs
// such a tool takes it from the bar where it is shown, otherwise from Više, as a student would.
import type { Page } from "@playwright/test";

export async function clickBarTool(page: Page, tool: string, name: RegExp): Promise<void> {
  const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`).first();
  // The bar can refit between the check and the click (a block style change moves tools), so a shown tool
  // that folds away meanwhile is taken from Više instead.
  if (await button.isVisible()) {
    try {
      return await button.click({ timeout: 3000 });
    } catch {
      if (await button.isVisible()) throw new Error(`bar tool "${tool}" is shown but cannot be clicked`);
    }
  }
  await page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Više", exact: true }).click();
  await page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name }).click();
}
