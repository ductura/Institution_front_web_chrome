// ED-TRAKA-GORE (Daniel 12. 12.): the one top bar is always one row and folds the row's tools (Za provjeru, Oznake,
// Traži, Prikaz, Izvezi, Naredbe ..., the editing group last) behind "⋯" as the width runs out. "⋯" opens the "Svi alati"
// palette, where the folded tools sit in the sample's groups. A test that needs such a tool takes it from the bar
// where it is shown, otherwise from the palette, as a student would.
import { expect, type Locator, type Page } from "@playwright/test";

/** The "Svi alati" palette dialog opened by the "⋯" button of the formatting toolbar. */
export function allTools(page: Page): { dialog: Locator; search: Locator; list: Locator } {
  const dialog = page.getByRole("dialog", { name: "Svi alati", exact: true });
  return {
    dialog,
    search: dialog.getByRole("combobox", { name: "Pretraži naredbe" }),
    list: dialog.getByRole("listbox", { name: "Svi alati", exact: true }),
  };
}

/** Opens the palette from the "⋯" button, filtered by `query` when given. */
export async function openAllTools(page: Page, query?: string): Promise<ReturnType<typeof allTools>> {
  const palette = allTools(page);
  const more = page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true });
  await more.click({ timeout: 2000 });
  await expect(palette.dialog).toBeVisible({ timeout: 2000 });
  if (query !== undefined) await palette.search.fill(query);
  return palette;
}

/** Opens "⋯" and clicks the option matching `name` in the "Svi alati" listbox (search by `query`, default the plain label). */
export async function pickAllTool(page: Page, name: RegExp, query?: string): Promise<void> {
  const palette = await openAllTools(page, query ?? name.source.replace(/\\b|\^|\$|\(.*$/gu, "").replace(/\\/gu, ""));
  await palette.list.getByRole("option", { name }).first().click({ timeout: 2000 });
}

/** The row's tools that the palette lists once, under the sample's name (bar-entries.ts). */
const PALETTE_NAME: Readonly<Record<string, string>> = { comment: "Komentiraj", find: "Pronađi", export: "Izvoz rada" };

export async function clickBarTool(page: Page, tool: string, name: RegExp): Promise<void> {
  const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`).first();
  const palette = allTools(page);
  // Search with the plain label: the option name may carry a hint suffix, so the click matches by regex on the list.
  const query = PALETTE_NAME[tool] ?? name.source.replace(/\s*›.*$/u, "").replace(/\\b|\^|\$|\(.*$/gu, "").replace(/\\/gu, "");
  // A menu tool is "Prikaz ›" on the bar; in the palette its "›" is the hint, so the option is named "Prikaz" alone.
  const listed = PALETTE_NAME[tool] ? new RegExp(`^${PALETTE_NAME[tool]}`, "u") : name.source.includes("›") ? new RegExp(`${name.source.replace(/\s*›.*$/u, "")}$`, name.flags) : name;
  const item = palette.list.getByRole("option", { name: listed }).first();
  // The bar can refit at any moment (typing, a block style change, the panel settling), so a tool moves between the
  // bar and the palette: seen hidden, then back on the bar once the palette is open (ZEL-WEB-1312-E2E-ED, main 8e80c655).
  // Each try looks again where the tool is now; the tool itself must still be clicked, from one place or the other.
  await expect(async () => {
    if (await palette.dialog.isVisible()) {
      if (await item.isVisible()) return await item.click({ timeout: 2000 });
      await page.keyboard.press("Escape");
      await expect(palette.dialog).toBeHidden({ timeout: 2000 });
    }
    if (await button.isVisible()) return await button.click({ timeout: 2000 });
    await openAllTools(page, query);
    await item.click({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
}
