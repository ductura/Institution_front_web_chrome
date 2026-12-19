import { expect, test } from "@playwright/test";

import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { otvori } from "./viz/otvori";

const work = SCREENS.find((screen) => screen.name === "student: rad")!;

for (const width of [1440, 400]) {
  for (const theme of ["dark", "light"] as const) {
    test(`ZIP editor overlays at ${width}px in the ${theme} theme`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await otvori(page, work, "puno");
      await skipGuide(page);
      await setTheme(page, theme);

      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      await editor.click();
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText("@");

      const popover = page.getByRole("dialog", { name: "Izvori", exact: true });
      const action = popover.getByRole("option", { name: /Dodaj novi izvor/ });
      // STUD-0 (Daniel 13. 12.): --raised is the student package's (#2c2d2c dark, #fffefa light).
      const raised = theme === "dark" ? "rgb(44, 45, 44)" : "rgb(255, 254, 250)";
      await expect(action).toBeVisible();
      await expect(popover).toHaveCSS("background-color", raised);
      await expect(popover).toHaveCSS("backdrop-filter", "none");
      await expect(popover).toHaveCSS("border-radius", "6px");
      await expect(popover).toHaveCSS("min-width", "220px");

      await action.click();
      const dialog = page.getByRole("dialog", { name: "Brzi izvor", exact: true });
      await expect(dialog).toBeVisible();
      await expect(popover).toBeHidden();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(dialog).toHaveCSS("background-color", raised);
      await expect(dialog).toHaveCSS("border-radius", "10px");
      await expect(dialog).toHaveCSS("padding", "20px");
      await expect(dialog.getByRole("heading")).toHaveCSS("font-size", "22px");

      const box = (await dialog.boundingBox())!;
      const narrow = width <= 640;
      expect(box.width).toBeCloseTo(narrow ? width - 16 : 620, 0);
      expect(box.x).toBeCloseTo((width - box.width) / 2, 0);
      expect(box.y).toBeCloseTo(narrow ? 16 : 64, 0);
      if (narrow) {
        const cancel = (await dialog.getByRole("button", { name: "Odustani", exact: true }).boundingBox())!;
        expect(cancel.height).toBeGreaterThanOrEqual(44);
        expect(cancel.width).toBeLessThan(box.width / 2);
      }

      await axe(page, info, `editor-overlays-${width}-${theme}`);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(editor).toBeFocused();
    });
  }
}
