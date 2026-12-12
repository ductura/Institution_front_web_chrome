// WEB-1805 (M11.6, D-276 NQ01, D-248, F-03): every main screen, for its role,
// passes axe without a critical or serious finding in both themes and at
// mobile width (criterion 1) and shows keyboard focus on every Tab stop
// (criterion 2). It also keeps a title of its own (WCAG 2.4.2), headings that
// never skip a level (1.3.1), a first Tab stop that skips to the content
// (2.4.1, VIZ-WCAG N3/N4) and reflows at 320 px (WCAG 1.4.10). One page load
// per screen, each check a step, so the pass runs with the app's e2e. Over the
// fake server of the "puno" scenario (VIZ-WCAG-LAZNI): every read answers from
// the contract's vectors, so axe sees each screen with its data, not its
// "cannot be read" state. Invented data only.
import { type Page, expect, test } from "@playwright/test";

import { openAllFolds } from "../fixtures/folds";
import { otvori } from "../viz/otvori";
import { axe, hiddenFocus, setTheme, settle } from "./check";
import { SCREENS } from "./screens";

/** Tabs from the top of the document to the skip link and lists the controls it covers while focused. */
async function coveredBySkipLink(page: Page): Promise<string[]> {
  await page.evaluate(() => {
    const body = document.body;
    body.tabIndex = -1;
    body.focus();
    body.removeAttribute("tabindex");
    window.scrollTo(0, 0);
  });
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toHaveText("Preskoči na sadržaj");
  return page.evaluate(() => {
    const skip = document.querySelector<HTMLElement>(".skip-link")!.getBoundingClientRect();
    // Controls a pointer can reach: shown and not taken out of the Tab order (a closed panel's heading is not one).
    return [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.classList.contains("skip-link") && el.checkVisibility({ visibilityProperty: true }))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 &&
          r.left < skip.right && r.right > skip.left && r.top < skip.bottom && r.bottom > skip.top;
      })
      .map((el) => `${el.tagName.toLowerCase()}[${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}]`);
  });
}

async function blurSkipLink(page: Page): Promise<void> {
  await page.locator("body").evaluate((body) => {
    (document.activeElement as HTMLElement | null)?.blur();
    body.focus();
  });
}

for (const screen of SCREENS) {
  test(`${screen.name}: axe A/AA, title, reflow and visible focus`, async ({ page }, info) => {
    await page.setViewportSize({ width: 1250, height: 900 });
    await otvori(page, screen, "puno");

    await test.step("title of its own (WCAG 2.4.2)", async () => {
      await expect(page).toHaveTitle(/^.+, Ductura$/);
    });
    await test.step("headings never skip a level (WCAG 1.3.1)", async () => {
      const skips = await page.evaluate(() => {
        const shown = [...document.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")]
          .filter((h) => h.getClientRects().length > 0 && getComputedStyle(h).visibility !== "hidden");
        const found: string[] = [];
        // A region before the page's h1 (the editor's first-steps guide in its bar)
        // may open at h2, as axe's heading-order allows; every later step is checked.
        let last = 0;
        for (const h of shown) {
          const level = Number(h.tagName[1]);
          if (level > Math.max(last, 1) + 1) found.push(`h${last} → ${h.tagName.toLowerCase()} „${h.textContent?.trim().slice(0, 40)}”`);
          last = level;
        }
        return found;
      });
      expect(skips).toEqual([]);
    });
    await test.step("the first Tab stop skips to the content (WCAG 2.4.1)", async () => {
      // Start from the top of the document, as after a fresh load: a field the
      // screen focuses on its own would otherwise be where Tab starts.
      await page.evaluate(() => {
        const body = document.body;
        body.tabIndex = -1;
        body.focus();
        body.removeAttribute("tabindex");
        window.scrollTo(0, 0);
      });
      await page.keyboard.press("Tab");
      const skip = page.locator(":focus");
      await expect(skip).toHaveText("Preskoči na sadržaj");
      await expect(skip).toHaveAttribute("href", "#sadrzaj");
      await expect(page.locator("#sadrzaj")).toHaveCount(1);
      await page.keyboard.press("Enter");
      await expect(page.locator("#sadrzaj")).toBeFocused();
    });
    await test.step("axe, dark theme, 1250 px", () => axe(page, info, "dark-1250"));
    await test.step("keyboard focus is visible on every Tab stop", async () => {
      expect(await hiddenFocus(page)).toEqual([]);
    });
    await test.step("axe, light theme, 1250 px", async () => {
      await setTheme(page, "light");
      await axe(page, info, "light-1250");
    });
    if (screen.path.includes("/predaja/")) {
      // WEB-PREDAJA-SAZETO: the submission folds its checks and summary into lines; scan once more with all of them open.
      await test.step("axe, light theme, 1250 px, every fold open", async () => {
        await openAllFolds(page);
        await axe(page, info, "light-1250-otvoreno");
      });
    }
    await test.step("from the tablet width up the focused skip link covers no control of the side bar (DIZ-PRESKOCI-DESK)", async () => {
      // Only screens in the shell, whose side bar holds the top left; the editor lays out its own workspace.
      const shell = page.locator("[data-mode]");
      if (await shell.count() === 0) return;
      for (const width of [1440, 1250, 1050, 800]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(shell).not.toHaveAttribute("data-mode", "mobile");
        await settle(page);
        expect(await coveredBySkipLink(page), `${width} px`).toEqual([]);
        await blurSkipLink(page);
      }
      await page.setViewportSize({ width: 1250, height: 900 });
    });
    await test.step("axe, dark theme, 400 px", async () => {
      await setTheme(page, "dark");
      await page.setViewportSize({ width: 400, height: 860 });
      // The side bar takes the phone layout first (its page then glides into place); settle waits for the glide.
      const shell = page.locator("[data-mode]");
      if (await shell.count() > 0) await expect(shell).toHaveAttribute("data-mode", "mobile");
      await settle(page);
      await axe(page, info, "dark-400");
    });
    await test.step("at 400 px the focused skip link covers no control of the shell's bar (DIZ-PRESKOCI-MOB)", async () => {
      // Only screens in the shell, whose phone bar the skip link now steps above; the editor lays out its own
      // workspace and is checked on its own.
      if (await page.locator("[data-mode]").count() === 0) return;
      expect(await coveredBySkipLink(page)).toEqual([]);
      await axe(page, info, "dark-400-skip");
      await blurSkipLink(page);
    });
    await test.step("at 320 px no horizontal scrolling (WCAG 1.4.10)", async () => {
      await page.setViewportSize({ width: 320, height: 640 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(0);
    });
  });
}
