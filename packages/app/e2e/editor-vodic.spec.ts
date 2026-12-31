// ED-VODIC: the first work opens the spotlight tour ("Vodič") by itself, focus on its "Dalje" button. Only "Završi" or
// "Preskoči vodič" mark it seen; a tour closed with Esc (or left open and reloaded) comes back next time. Pomoć > Vodič
// starts it again at any time. Invented assignment, invented server.
import { axe, hiddenFocus, setTheme, settle } from "./a11y/check";

import { pickAllTool } from "./fixtures/bar-tool";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5b";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e2a";
const SCOPE = "b".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o planinskim stazama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
}

const tour = (page: Page) => page.locator('[role="dialog"][aria-labelledby="tour-title"]');
const editor = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

async function open(page: Page) {
  await page.goto(PATH);
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
}

/** How far everything around the sheet is scrolled, the window included. */
const scrolled = (page: Page) => editor(page).evaluate((sheet) => {
  const all = [Math.round(window.scrollY)];
  for (let box = sheet.parentElement; box; box = box.parentElement) all.push(Math.round(box.scrollTop));
  return all;
});

/** The tour stays away: it would have come 700 ms after opening. */
async function staysAway(page: Page) {
  await page.waitForTimeout(2000);
  await expect(tour(page)).toHaveCount(0);
}

test("the first work opens the tour by itself, focus on Dalje; Dalje and Natrag step through it", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(tour(page)).toBeVisible();
  await expect(tour(page)).toContainText(/1 od \d+/u);
  await expect(tour(page).getByRole("heading", { name: "Načini rada" })).toBeVisible();
  await expect(tour(page).getByRole("button", { name: "Dalje" })).toBeFocused();
  await expect(tour(page).getByRole("button", { name: "Natrag" })).toHaveCount(0);
  await tour(page).getByRole("button", { name: "Dalje" }).click();
  await expect(tour(page)).toContainText(/2 od \d+/u);
  await tour(page).getByRole("button", { name: "Natrag" }).click();
  await expect(tour(page)).toContainText(/1 od \d+/u);
  await expect(tour(page).getByRole("heading", { name: "Načini rada" })).toBeVisible();
});

test("a student already writing keeps the keyboard and the sheet: the tour stays away", async ({ page }) => {
  await server(page);
  await page.goto(PATH);
  // Into the sheet as soon as it is there, well before the 700 ms the tour waits.
  await page.waitForFunction(() => {
    const sheet = document.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');
    sheet?.focus();
    return sheet !== null && document.activeElement === sheet;
  }, undefined, { timeout: 20_000, polling: "raf" });
  await page.keyboard.type("Oglednapisanje");
  await staysAway(page);
  await page.keyboard.type(" nastavak");
  await expect(editor(page)).toContainText("Oglednapisanje nastavak");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".ProseMirror"))).toBe(true);
  // Not marked seen: it comes back with a visit where nobody is writing yet.
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(tour(page)).toBeVisible();
});
test("the tour locks the editor behind it: a click on the sheet does not reach it", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(tour(page)).toBeVisible();
  const sheetBox = await editor(page).boundingBox();
  await page.mouse.click(sheetBox!.x + 8, sheetBox!.y + 8);
  await expect(tour(page)).toBeVisible();
  await expect(editor(page)).not.toBeFocused();
});

test("left open or closed with Esc, the tour comes back with the next visit", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(tour(page)).toBeVisible();
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(tour(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(tour(page)).toBeVisible();
});

test("'Preskoči vodič' marks it seen: it does not come back by itself", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await server(page);
  await open(page);
  await expect(tour(page)).toBeVisible();
  const before = await scrolled(page);
  await tour(page).getByRole("button", { name: "Preskoči vodič" }).click();
  await expect(tour(page)).toHaveCount(0);
  // The student can write at once, without a click on the sheet.
  await expect(editor(page)).toBeFocused();
  // The sheet stays where it was: ProseMirror would bring the cursor into view a moment after a bare focus.
  await page.waitForTimeout(500);
  expect(await scrolled(page)).toEqual(before);
  await page.keyboard.type("Oglednapisanje");
  await expect(editor(page)).toContainText("Oglednapisanje");
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await staysAway(page);
});

test("'Završi' on the last step marks it seen; Pomoć > Vodič still starts it", async ({ page }) => {
  // Walks every step of the tour, then reloads and starts it again: over 30 s on a loaded CI shard.
  test.setTimeout(60_000);
  await server(page);
  await open(page);
  await expect(tour(page)).toBeVisible();
  const next = tour(page).getByRole("button", { name: "Dalje" });
  while (await next.count()) await next.click();
  await tour(page).getByRole("button", { name: "Završi" }).click();
  await expect(tour(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await staysAway(page);
  // Pomoć sits on the bar when it fits and under Više when the bar is narrow; both reach the same menu.
  const help = page.getByRole("button", { name: "Pomoć", exact: true });
  if (await help.isVisible()) await help.click();
  else {
    await pickAllTool(page, /^Pomoć(\s*›)?$/u, "Pomoć");
  }
  await page.getByRole("menuitem", { name: "Vodič" }).click();
  await expect(tour(page)).toBeVisible();
  await expect(tour(page)).toContainText(/1 od \d+/u);
  // Started by hand it ends in the text too, with the keyboard (ED-STUD-VODIC-FOKUS).
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  await expect(editor(page)).toBeFocused();
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`a11y: ${width} px, ${theme}: the tour passes axe, no overflow, focus stays on its card`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await server(page);
      await open(page);
      await expect(tour(page)).toBeVisible();
      // After the page is there: a theme set before the visit is gone with it.
      await setTheme(page, theme);
      // The toolbar under the tour may still be fading in its colours.
      await settle(page);
      await axe(page, test.info(), `vodic ${width} ${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-labelledby="tour-title"]'))).toBe(true);
      }
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}

test("IDE-R15: remember a used tool in this tab when persistent writes fail", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith("ductura:editor-onboarding:v1:")) {
        throw new DOMException("Quota", "QuotaExceededError");
      }
      write.call(this, key, value);
    };
  });
  await server(page);
  await open(page);
  const modes = tour(page).getByRole("heading", { name: "Načini rada" });
  await expect(modes).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  const navigation = page.getByRole("navigation", { name: "Način rada" });
  await navigation.getByRole("button", { name: "Čitanje" }).click();
  await navigation.getByRole("button", { name: "Pisanje" }).click();
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(tour(page)).toBeVisible();
  await expect(modes).toHaveCount(0);
  await expect(tour(page).getByRole("button", { name: "Dalje" })).toBeFocused();
});

test.describe("tour on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("skipping leaves the sheet still until the student taps to write", async ({ page }) => {
    await server(page);
    await open(page);
    await expect(tour(page)).toBeVisible();
    const before = await scrolled(page);
    await tour(page).getByRole("button", { name: "Preskoči vodič" }).tap();
    await expect(tour(page)).toHaveCount(0);
    // As on desktop, let any delayed scroll to the cursor run.
    await page.waitForTimeout(500);
    await expect(editor(page)).not.toBeFocused();
    expect(await scrolled(page)).toEqual(before);
    await editor(page).tap({ position: { x: 50, y: 30 } });
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type("Oglednapisanje");
    await expect(editor(page)).toContainText("Oglednapisanje");
  });
});

for (const width of [390, 1280]) {
  test(`the guide leaves the writing area clear at every step at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 720 });
    await server(page);
    await open(page);
    await expect(tour(page)).toBeVisible();
    const stage = page.locator("[data-work-scroll]");
    const next = tour(page).getByRole("button", { name: "Dalje" });
    for (;;) {
      const area = (await stage.boundingBox())!;
      const card = (await tour(page).boundingBox())!;
      expect(area.height).toBeGreaterThan(100);
      expect(card.y).toBeGreaterThanOrEqual(area.y + area.height);
      expect(card.y + card.height).toBeLessThanOrEqual(720);
      if (!(await next.count())) break;
      await next.click();
    }
    await tour(page).getByRole("button", { name: "Završi" }).click();
    await expect(editor(page)).toBeFocused();
  });
}

test("resizing skips hidden targets and keeps the current target when it returns to a wider layout", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await server(page);
  await open(page);
  const title = tour(page).getByRole("heading");
  await expect(title).toHaveText("Načini rada");
  for (const width of [720, 390, 320, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(title).toHaveText("Stanje spremanja");
    await expect(tour(page).getByRole("button", { name: "Dalje" })).toBeFocused();
  }
  await tour(page).getByRole("button", { name: "Natrag" }).click();
  await expect(title).toHaveText("Načini rada");
  await page.keyboard.press("Escape");
  await expect(editor(page)).toBeFocused();
});
