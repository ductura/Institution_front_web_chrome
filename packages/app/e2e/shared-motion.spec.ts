import { expect, test } from "@playwright/test";
import { SCREENS } from "./a11y/screens";
import { otvori } from "./viz/otvori";

for (const path of ["/student/moji-zadaci", "/nastavnik/moji-kolegiji", "/ustanova/korisnici", "/operater/mjerila-pilota"]) {
  test("shell motion keeps search usable on a phone and honours reduced motion on " + path, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await otvori(page, SCREENS.find(screen => screen.path === path)!, "puno");
    const student = path === "/student/moji-zadaci";
    const menu = student
      ? page.getByRole("navigation", { name: "Studentska navigacija" }).getByRole("button", { name: "Pretraga", exact: true })
      : path.startsWith("/operater/")
      ? page.getByRole("button", { name: /izbornik$/i })
      : page.getByRole("navigation", { name: /^(Studentska|Nastavnička|Administratorska) navigacija$/ })
          .getByRole("button", { name: "Profil", exact: true });
    const dialog = page.getByRole("dialog", { name: "Pretraga" });
    const input = dialog.getByRole("combobox");
    // Inspect the configured transitions, independent of how fast the CI browser renders.
    const motion = () => dialog.evaluate(element => {
      const active = (style: CSSStyleDeclaration, property: string) =>
        style.transitionProperty.includes(property) && parseFloat(style.transitionDuration) > 0.01;
      return {
        panel: active(getComputedStyle(element), "translate"),
        backdrop: active(getComputedStyle(element, "::backdrop"), "opacity"),
      };
    });

    await menu.focus();
    await menu.press(student ? "Enter" : "Control+k");
    await expect(input).toBeFocused();
    expect(await motion()).toEqual({ panel: true, backdrop: true });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(menu).toBeFocused();

    await page.emulateMedia({ reducedMotion: "reduce" });
    await menu.press(student ? "Enter" : "Control+k");
    await expect(input).toBeFocused();
    expect(await motion()).toEqual({ panel: false, backdrop: false });
    await input.fill("a");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(input).toBeInViewport();
    await expect(input).toHaveValue("a");
    await expect(input).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
    await dialog.getByRole("button", { name: "Zatvori pretragu" }).click();
    await expect(dialog).toBeHidden();
  });
}
