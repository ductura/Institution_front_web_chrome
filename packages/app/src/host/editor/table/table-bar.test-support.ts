// The table bar in a jsdom test: its commands stand in menus (TableMenus.tsx), so a command is pressed through its menu.
import { act } from "react";

const named = (label: string) => [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')]
  .find((x) => x.textContent?.replace(/^✓ /u, "") === label);

export const closeMenu = () => act(async () => { document.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })); });

/** Opens the menu of the bar that holds `label` (or only the one called `menuName`: a colour stands in three of them) and gives the item back, or undefined when no menu holds it. */
export async function barItem(label: string, menuName?: string): Promise<HTMLElement | undefined> {
  await closeMenu();
  const menus = [...document.querySelectorAll<HTMLElement>('[data-table-bar] [aria-haspopup="menu"]')];
  for (const menu of menuName ? menus.filter((x) => x.getAttribute("aria-label") === menuName) : [null, ...menus]) {
    if (menu) await act(async () => { menu.click(); });
    const found = named(label);
    if (found) return found;
    await closeMenu();
  }
  return undefined;
}

export async function press(label: string, menuName?: string): Promise<void> {
  const item = await barItem(label, menuName);
  if (!item) throw new Error(`The table bar has no "${label}"`);
  await act(async () => { item.click(); });
}
