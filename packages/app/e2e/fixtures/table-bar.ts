// The table bar (ED-TRAKA-TABLICE): one row of menus. A command is pressed through the menu that holds it.
import { expect, type Locator, type Page } from "@playwright/test";

export const tableBar = (page: Page) => page.locator("[data-table-bar]");

/** Opens a menu of the bar and gives its item back; `exact` names, with the tick of a chosen one. */
export async function barItem(page: Page, menu: string, item: string): Promise<Locator> {
  const opener = tableBar(page).getByRole("button", { name: menu, exact: true });
  await opener.click();
  const found = page.getByRole("menu", { name: menu, exact: true }).getByRole(menu === "Boje" ? "menuitemradio" : "menuitem", { name: item, exact: true }).first();
  await expect(found).toBeVisible();
  return found;
}

export async function pressBarItem(page: Page, menu: string, item: string) {
  await (await barItem(page, menu, item)).click();
  await expect(page.getByRole("menu", { name: menu, exact: true })).toHaveCount(0);
}
