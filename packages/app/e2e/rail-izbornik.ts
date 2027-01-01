import type { Page } from "@playwright/test";

/**
 * VIZ-TRAKA-VAL-A: on a desktop the footer links, the theme switch and Odjava sit in the avatar menu of
 * the rail, closed (and out of the accessibility tree) until the avatar is pressed. Opens it if it is shut.
 */
export async function openAccountMenu(page: Page): Promise<void> {
  const avatar = page.locator('aside button:has(+ [role="group"])');
  if ((await avatar.getAttribute("aria-expanded")) === "false") await avatar.click();
  const help = page.getByRole("button", { name: "Pomoć i informacije", exact: true });
  if (await help.isVisible() && (await help.getAttribute("aria-expanded")) === "false") await help.click();
  // The menu fades in; a contrast check in the middle of the fade would read blended colours.
  await page.locator('aside button[aria-expanded="true"] + [role="group"]').evaluate((menu) =>
    Promise.all(menu.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined))));
}