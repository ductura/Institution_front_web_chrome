// ED-05 (NF2-P20): the first work opens the "Prvi koraci" guide by itself as in the prototype (Daniel 3. 12.:
// the editor follows it pixel for pixel, which overrides EDF-2/P3), focus on its heading. A student who is
// already writing (editor focused) keeps the keyboard and only gets the short notice, "Pokaži vodič" opens the
// guide. Only "Završi vodič" or "Preskoči vodič" mark it seen. A guide left open (reload) or closed with Esc
// comes back next time. Invented assignment, invented server.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5b";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e2a";
const SCOPE = "b".repeat(64);
const TAG = "izmisljena-oznaka-prijave-0005";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG },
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

// The guide asked for is a modal dialog (prototype #dlg); the notice beside the sheet stays a region.
const guide = (page: Page) => page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" }));
const editor = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

async function open(page: Page) {
  await page.goto(PATH);
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
}

/** A student who starts writing at once: the sheet is focused in the page as soon as it is there, well within the
 * guide's 700 ms (a poll from the test could land after them on a slow runner and miss the moment). */
async function openWriting(page: Page) {
  await page.goto(PATH);
  await page.waitForFunction(() => {
    const sheet = document.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');
    sheet?.focus();
    return sheet !== null && document.activeElement === sheet;
  }, undefined, { timeout: 20_000, polling: "raf" });
  await expect(editor(page)).toBeVisible();
}

/** The guide stays away: it would have come 700 ms after opening. */
async function staysAway(page: Page) {
  await page.waitForTimeout(2000);
  await expect(guide(page)).toHaveCount(0);
}

test("the first work opens the guide by itself, focus on its heading; Natrag and Dalje step through it", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(guide(page)).toBeVisible();
  await expect(guide(page)).toContainText("Oko 2 minute Prvi koraci 1 od 3");
await expect(guide(page)).not.toContainText("Prvi koraci su u izborniku Prikaz, ako ih želite pogledati.");
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
  await expect(guide(page).getByRole("button", { name: "Natrag" })).toHaveCount(0);
  await guide(page).getByRole("button", { name: "Dalje" }).click();
  await expect(guide(page)).toContainText("Prvi koraci 2 od 3");
  await guide(page).getByRole("button", { name: "Natrag" }).click();
  await expect(guide(page)).toContainText("Prvi koraci 1 od 3");
});

test("a student already writing gets the short notice beside the sheet; 'Pokaži vodič' opens the guide", async ({ page }) => {
  await server(page);
  await openWriting(page);
  await expect(guide(page)).toBeVisible();
  await expect(guide(page)).toContainText("Prvi koraci su u izborniku Prikaz, ako ih želite pogledati.");
  await expect(guide(page)).not.toContainText("Prvi koraci 1 od 3");
  await expect(guide(page).getByRole("heading", { name: "Prvi koraci" })).not.toBeFocused();
  // ED-OGL-6: the short notice is the sample's #toast, one compact row at the bottom centre: low, inside the
  // window, and below the work's title instead of over it.
  const box = await guide(page).boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.width).toBeLessThanOrEqual(viewport.width * 0.92 + 1);
  expect(box!.height).toBeLessThan(120);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height - 40);
  const title = await page.locator(".ProseMirror h1, [data-work-title]").first().boundingBox();
  if (title) expect(box!.y).toBeGreaterThan(title.y + title.height);
  await guide(page).getByRole("button", { name: "Pokaži vodič" }).click();
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
  await expect(guide(page)).toContainText("Oko 2 minute Prvi koraci 1 od 3");
});

test("left open or closed with Esc, the guide comes back with the next visit", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(guide(page)).toBeVisible();
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(guide(page)).toBeVisible();
  await guide(page).getByRole("heading", { name: "Navod s @" }).press("Escape");
  await expect(guide(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(guide(page)).toBeVisible();
});

test("Esc with nothing focused closes the notice, which never had focus, and it comes back next time", async ({ page }) => {
  await server(page);
  await openWriting(page);
  await expect(guide(page)).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(guide(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await expect(guide(page)).toBeVisible();
});

test("'Preskoči vodič' marks it seen: it does not come back by itself", async ({ page }) => {
  await server(page);
  await open(page);
  await guide(page).getByRole("button", { name: "Preskoči vodič" }).click();
  await expect(guide(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await staysAway(page);
});

test("'Završi vodič' marks it seen; Prikaz → Prvi koraci still opens it, focus on its heading", async ({ page }) => {
  await server(page);
  await open(page);
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
  await guide(page).getByRole("button", { name: "Dalje" }).click();
  await guide(page).getByRole("button", { name: "Dalje" }).click();
  await guide(page).getByRole("button", { name: "Završi vodič" }).click();
  await expect(guide(page)).toHaveCount(0);
  await page.reload();
  await expect(editor(page)).toBeVisible({ timeout: 20_000 });
  await staysAway(page);
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Prvi koraci" }).click();
  await expect(guide(page)).toBeVisible();
  await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
});

test("a student already writing keeps the keyboard when the guide comes", async ({ page }) => {
  await server(page);
  await openWriting(page);
  await page.keyboard.press("Control+End");
  await expect(guide(page)).toBeVisible();
  await page.keyboard.type(" Oglednapisanje");
  await expect(editor(page)).toContainText("Oglednapisanje");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".ProseMirror"))).toBe(true);
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`a11y: ${width} px, ${theme}: the guide passes axe, no overflow, focus visible`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await setTheme(page, theme);
      await server(page);
      await open(page);
      await expect(guide(page)).toBeVisible();
      await expect(guide(page).getByRole("heading", { name: "Navod s @" })).toBeFocused();
      await axe(page, test.info(), `prvi koraci vodic ${width} ${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      await page.keyboard.press("Tab");
      await expect(guide(page).getByRole("button", { name: "Preskoči vodič" })).toBeFocused();
      expect(await hiddenFocus(page)).toEqual([]);
    });

    test(`a11y: ${width} px, ${theme}: the notice beside the sheet passes axe, no overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await setTheme(page, theme);
      await server(page);
      await openWriting(page);
      await expect(guide(page)).toContainText("Prvi koraci su u izborniku Prikaz, ako ih želite pogledati.");
      await axe(page, test.info(), `prvi koraci ${width} ${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
    });
  }
}
