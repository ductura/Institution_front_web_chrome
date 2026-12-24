import type { Locator, Page } from "@playwright/test";

import { fakeServer } from "./a11y/fake-server";
import { setTheme } from "./a11y/check";
import { openDraft } from "./fixtures/editor-draft";
import { submittedPath, teacherSubmitted } from "./fixtures/teacher-submitted";
import { expect, test } from "./fixtures/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { otvori } from "./viz/otvori";

// Daniel 24 Dec 2026: the name beside the mark is the same in both themes: face, size, weight, letter spacing, the mark
// and the gap to it. Only the colour follows the theme. The replay has its own test beside its top bar.
const shell = (role: "student" | "teacher" | "institution_admin", path: string) => async (page: Page) => {
  await fakeServer(page, role);
  await page.goto(`/aplikacija${path}`);
  return page.locator("[data-shell] aside [class*=brand]").first();
};
const studio = async (page: Page) => {
  await otvori(page, { name: "nastavnik: rad studenta", role: "teacher", path: `/nastavnik/rad/${PREDANI_RAD}` }, "puno");
  return page.getByRole("button", { name: "Ductura, glavna navigacija" });
};

const publicName = (path: string, part: "header" | "footer") => async (page: Page) => {
  await fakeServer(page, null);
  await page.goto(`/aplikacija${path}`);
  return page.locator(`${part} a:has(svg)`, { hasText: "Ductura" }).first();
};

const SCREENS: Record<string, (page: Page) => Promise<Locator>> = {
  "the editor": async (page) => {
    await openDraft(page);
    return page.locator("[data-one-bar] a[aria-label^=Ductura]").first();
  },
  "the student's start page": shell("student", "/student/moji-zadaci"),
  "the teacher's start page": shell("teacher", "/nastavnik/moji-kolegiji"),
  "the administrator's start page": shell("institution_admin", "/ustanova/pregled"),
  "the teacher's Studio": studio,
  "submitted work": async (page) => {
    await teacherSubmitted(page);
    await page.goto(submittedPath);
    return page.locator("[data-predani-rad] .fr-logo");
  },
  "sign-in": async (page) => {
    await fakeServer(page, null);
    await page.goto("/aplikacija/prijava");
    return page.locator("a[data-edge]", { hasText: "Ductura" }).first();
  },
  "the sign-in footer": publicName("/prijava", "footer"),
  "the public header": publicName("/naslovnica", "header"),
  "the public footer": publicName("/naslovnica", "footer"),
};

/** What the reader sees of the name and its mark; a name the width hides still has its face, but no gap. */
const look = (brand: Locator) => brand.evaluate((el) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let text = walker.nextNode();
  while (text && !text.textContent!.trim()) text = walker.nextNode();
  const range = document.createRange();
  range.selectNodeContents(text!);
  const word = range.getBoundingClientRect(), mark = el.querySelector("svg, img")!.getBoundingClientRect();
  const { fontFamily, fontSize, fontWeight, fontStyle, letterSpacing, lineHeight } = getComputedStyle(text!.parentElement!);
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    text: text!.textContent!.trim(), fontFamily, fontSize, fontWeight, fontStyle, letterSpacing, lineHeight,
    word: [round(word.width), round(word.height)], mark: [round(mark.width), round(mark.height)],
    gap: word.width > 0 ? [round(word.left - mark.right), round(word.top - mark.top)] : null,
  };
});

for (const width of [1440, 390]) {
  for (const [name, open] of Object.entries(SCREENS)) {
    test(`the name beside the mark is the same in both themes: ${name}, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const brand = await open(page);
      await expect(brand).toBeAttached({ timeout: 20_000 });
      await page.evaluate(() => document.fonts.ready);
      await setTheme(page, "dark");
      const dark = await look(brand);
      await setTheme(page, "light");
      expect(await look(brand)).toEqual(dark);
      expect(dark.text).toBe("Ductura");
      if (width === 1440) expect(dark.gap).not.toBeNull();
    });
  }
}

test("the Studio dialog keeps the same name in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await studio(page);
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const frame = page.frameLocator('iframe[title="Ductura Studio"]');
  await frame.getByRole("button", { name: "Nastavnik", exact: true }).click();
  await frame.getByRole("button", { name: "Alati aplikacije" }).click();
  const logo = page.getByRole("dialog", { name: "Studio", exact: true }).locator("header [class*=logo]");
  await setTheme(page, "dark");
  const dark = await look(logo);
  await setTheme(page, "light");
  expect(await look(logo)).toEqual(dark);
  expect(dark.gap).not.toBeNull();
});
