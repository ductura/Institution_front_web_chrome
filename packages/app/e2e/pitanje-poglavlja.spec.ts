// EF-100: the question of a chapter stays in view under its row while the chapter is written. Invented assignment and server.
import { expect, test } from "./fixtures/test";
import { setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { otvori } from "./viz/otvori";

const WORK = SCREENS.find((s) => s.name === "student: rad")!;

for (const theme of ["light", "dark"] as const) {
  for (const width of [1440, 820, 390]) {
    test(`EF-100: chapter question, ${width} ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await otvori(page, WORK, "puno");
      await setTheme(page, theme);
      await skipGuide(page);
      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      await editor.focus();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Ogledno poglavlje");
      await page.keyboard.press("Control+Alt+2");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Prvi ogledni odlomak.");

      const rail = width < 1440 ? page.getByRole("dialog", { name: "Struktura rada" }) : page.locator('aside[aria-label="Struktura rada"]');
      // Narrower than the desktop, the panel is a drawer: from the dock on the phone, from the top bar on the tablet.
      if (width < 1440) await (width < 600 ? page.locator("[data-student-dock]").getByRole("button", { name: "Sadržaj", exact: true }) : page.getByRole("button", { name: "Sadržaj i alati" })).click();
      // Nothing stands under the row until there is a question; the first one is written from the chapter's menu.
      await expect(rail.locator("[data-chapter-question]")).toHaveCount(0);
      await rail.getByRole("button", { name: "Radnje za poglavlje: Ogledno poglavlje" }).click();
      await page.getByRole("menuitem", { name: "Pitanje poglavlja" }).click();
      await page.getByRole("dialog", { name: "Pitanje poglavlja" }).getByRole("textbox").fill("Kako se gradski vrtovi razlikuju po tome tko o njima odlučuje?");
      await page.getByRole("dialog", { name: "Pitanje poglavlja" }).getByRole("button", { name: "Spremi" }).click();
      // On the phone the row's menu leads the drawer to the chapter sheet; the question is back on the list.
      if (width < 600) await rail.getByRole("button", { name: "Sadržaj rada" }).click();
      const saved = rail.getByRole("button", { name: /^Pitanje poglavlja: Kako se/ });
      await expect(saved).toBeVisible();
      await expect(editor).not.toContainText("tko o njima odlučuje");
      // The whole sentence fits in the button: nothing is cut off.
      expect(await saved.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `../../docs/snimke/pitanje-poglavlja/ploca-${width}-${theme}.png` });
    });
  }
}
