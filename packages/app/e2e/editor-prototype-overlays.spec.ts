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
      const glass = await page.evaluate(() => {
        const ref = document.body.appendChild(document.createElement("i"));
        ref.style.background = "var(--dialog-fill), var(--dialog-base)";
        const { backgroundColor, backgroundImage } = getComputedStyle(ref);
        ref.remove();
        return { backgroundColor, backgroundImage };
      });
      expect(glass.backgroundImage).toContain("linear-gradient");
      await expect(action).toBeVisible();
      await expect(popover).toHaveCSS("background-color", glass.backgroundColor);
      await expect(popover).toHaveCSS("background-image", glass.backgroundImage);
      await expect(popover).toHaveCSS("backdrop-filter", /blur\(22px\)/);
      await expect(popover).toHaveCSS("border-radius", "6px");
      await expect(popover).toHaveCSS("min-width", "220px");

      await action.click();
      const dialog = page.getByRole("dialog", { name: "Novi izvor", exact: true });
      await expect(dialog).toBeVisible();
      await expect(popover).toBeHidden();
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      // ED-PARITET-STUDENT: the window has the sample's frame (ogledni-rad editor.css `dialog`, mobile.css): the panel's
      // colour, a 19px corner and the padding in its parts; up to 760px it is a sheet at the bottom of the screen.
      const narrow = width <= 760;
      await expect(dialog).toHaveCSS("background-color", glass.backgroundColor);
      await expect(dialog).toHaveCSS("background-image", glass.backgroundImage);
      expect(await dialog.evaluate(el => getComputedStyle(el, "::before").backdropFilter)).toContain("blur(22px)");
      await expect(dialog).toHaveCSS("border-radius", narrow ? "20px 20px 0px 0px" : "19px");
      await expect(dialog).toHaveCSS("padding", "0px");
      await expect(dialog.locator("> header")).toHaveCSS("padding", narrow ? "11px 15px 11px 18px" : "14px 18px 14px 24px");
      await expect(dialog.locator("> header").getByRole("heading")).toHaveCSS("font-size", "15px");

      // The window comes in with a short slide; its place is measured once it stands.
      await dialog.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      const box = (await dialog.boundingBox())!;
      expect(box.width).toBeCloseTo(narrow ? width : 690, 0);
      expect(box.x).toBeCloseTo((width - box.width) / 2, 0);
      expect(box.y).toBeCloseTo(narrow ? 900 - box.height : (900 - box.height) / 2, 0);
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
