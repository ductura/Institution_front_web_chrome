// ED-04 (NF2-P6): beside "n riječi, opseg min do max" (separate parts, S-07) "Statistika rada" (opened from the bar's word count;
// the sample's bar carries no scope line any more) states where the text stands
// ("još n do donje granice", "unutar opsega", "iznad gornje granice za n"), without colour; a
// polite region says only the crossing of a limit, never the opening and never typing inside a
// band. Invented assignment, invented server; the range comes from student.assignment-requirements.get.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5a";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e1f";
const SCOPE = "b".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

type Range = { min: number; max: number } | null;

async function server(page: Page, range: () => Range) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o riječnim lukama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route(`**/api/v1/student/assignments/${ID}/requirements`, (route) => route.fulfill({ json: { wordRange: range() } }));
  // F4-V17-R01: an opened work with no text is given the template skeleton. This spec counts words from an empty
  // work, so the assignment has no template here (404, the same as an assignment without one).
  await page.route(`**/api/v1/student/assignments/${ID}/template/v2`, (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
}

const bar = (page: Page) => page.locator('footer[aria-label="Stanje rada"]');
const said = (page: Page) => bar(page).locator('[aria-live="polite"]');
const stats = (page: Page) => page.getByRole("dialog", { name: "Statistika rada" });

async function openStats(page: Page) {
  const count = bar(page).locator('[data-status-act="stats"]');
  // A phone hides the status bar (the sample has none); the same request then comes from the dock's and palette's entry.
  if (await count.isVisible()) await count.click(); else await count.dispatchEvent("click");
  await expect(stats(page)).toBeVisible();
  return stats(page);
}

async function closeStats(page: Page) {
  await stats(page).getByRole("button", { name: "Zatvori" }).first().click();
  await expect(stats(page)).toBeHidden();
}

/** What the scope line says now, read in the statistics window. */
async function scopeSays(page: Page, text: string | RegExp) {
  await expect(await openStats(page)).toContainText(text);
  await closeStats(page);
}

async function scopeSilent(page: Page, text: string | RegExp) {
  await expect(await openStats(page)).not.toContainText(text);
  await closeStats(page);
}

async function open(page: Page, range: Range | (() => Range)) {
  await server(page, typeof range === "function" ? range : () => range);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(bar(page)).toContainText(/\d+ riječ/);
  return editor;
}

/** The count the bar shows for the contract's opened work. */
async function wordsNow(page: Page): Promise<number> {
  const text = await bar(page).innerText();
  return Number(/([\d.]+) riječ/.exec(text)![1]!.replace(/\./g, ""));
}

async function typeAtEnd(page: Page, text: string) {
  await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(text);
}

test("below, within and over the range: the line states the fact, the region says only each crossing", async ({ page }) => {
  let range: Range = null;
  await open(page, () => range);
  const w = await wordsNow(page);
  await scopeSilent(page, "granic");

  range = { min: w + 2, max: w + 4 };
  await page.reload();
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  // S-07: the parts of the line are separate elements, so each is asserted on its own.
  await scopeSays(page, `${w} / ${w + 2} do ${w + 4} riječi`);
  await scopeSays(page, "još 2 do donje granice");
  // Opening the work says nothing.
  await expect(said(page)).toHaveText("");

  await typeAtEnd(page, " jedan");
  await scopeSays(page, "još 1 do donje granice");
  await expect(said(page)).toHaveText("");

  await typeAtEnd(page, " dva");
  await scopeSays(page, "unutar opsega");
  await expect(said(page)).toHaveText("Opseg: unutar granica.");

  await typeAtEnd(page, " tri četiri pet");
  await scopeSays(page, "iznad gornje granice za 1");
  await expect(said(page)).toHaveText("Opseg: iznad gornje granice za 1 riječ.");

  // Typing on above the limit changes the fact, and the region stays with the last crossing.
  await typeAtEnd(page, " šest");
  await scopeSays(page, "iznad gornje granice za 2");
  await expect(said(page)).toHaveText("Opseg: iznad gornje granice za 1 riječ.");

  await typeAtEnd(page, "");
  for (let i = 0; i < 2; i++) await page.keyboard.press("Control+Backspace");
  await scopeSays(page, "unutar opsega");
  await expect(said(page)).toHaveText("Opseg: unutar granica.");
});

test("the fact has no colour of its own: it is the ink of the window's summary", async ({ page }) => {
  await open(page, { min: 100000, max: 200000 });
  const window = await openStats(page);
  const scope = window.getByText(/do donje granice/);
  await expect(scope).toBeVisible();
  // It stands in the summary's own text, under the word count, so it carries that line's ink and no other.
  await expect(scope).toContainText(/znakov/u);
  const [own, ink] = await scope.evaluate((el) => {
    const probe = el.parentElement!.appendChild(document.createElement("span"));
    probe.style.color = "var(--ink-2)";
    const colours = [getComputedStyle(el).color, getComputedStyle(probe).color];
    probe.remove();
    return colours;
  });
  expect(own).toBe(ink);
});

test("without a range the bar shows no fact and the region stays silent", async ({ page }) => {
  await open(page, null);
  await typeAtEnd(page, " jedan dva tri");
  await scopeSilent(page, "granic");
  // The window's own note says "Procjena opsega"; what must be missing is the fact about a range.
  await scopeSilent(page, "unutar opsega");
  await expect(bar(page)).not.toContainText("opsega");
  await expect(said(page)).toHaveText("");
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`a11y: ${width} px, ${theme}: the scope line passes axe, wraps without overflow, focus visible`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await setTheme(page, theme);
      await open(page, { min: 100000, max: 200000 });
      const panel = await openStats(page);
      await expect(panel).toContainText("do donje granice");
      await expect(panel).toContainText("znakova s razmacima u glavnom tekstu");
      await expect(panel).toContainText("Znakovi bez razmaka");
      await expect(panel).toContainText("Kartice (1.800 znakova s razmacima)");
      await expect(panel).toContainText("Autorski arci (30.000 znakova s razmacima)");
      await axe(page, test.info(), `opseg ${width} ${theme}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBe(0);
      await closeStats(page);
      await page.keyboard.press("Tab");
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}
