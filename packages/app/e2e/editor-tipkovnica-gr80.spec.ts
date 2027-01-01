// GR-80: comments, suggestions, versions and the contribution of a team are reached and worked with the
// keyboard alone. No test here clicks. The server is the VIZ "prototip" scenario; every text is invented.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";
import { generatedServer } from "./viz/server";

type Overrides = Readonly<Record<string, unknown>>;

async function serve(page: Page, overrides: Overrides = {}) {
  const server = generatedServer("prototip");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path in overrides) return route.fulfill({ json: overrides[path] });
    const result = server.answer("student", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

async function openWork(page: Page) {
  await serve(page);
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // Out of the text the way a keyboard user leaves it: Esc chooses the block, the next Esc leaves the sheet.
  await editor.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(editor).not.toBeFocused();
}

/** Tab (or Shift+Tab) until the focus is on `target`; fails when the keyboard never gets there. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 200; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reaches ${target}`);
}

/** The focus is on something, not dropped to the page. */
const focusKept = (page: Page) => expect(page.locator(":focus")).toHaveCount(1);

test("komentar: odgovor, odustajanje i izbornik kartice samo tipkovnicom", async ({ page }) => {
  await openWork(page);
  const comments = page.getByRole("region", { name: "Komentari" });
  const reply = comments.getByRole("button", { name: "Odgovori", exact: true }).first();

  await tabTo(page, reply);
  await page.keyboard.press("Enter");
  const field = comments.getByRole("textbox", { name: "Vaš odgovor", exact: true });
  await expect(field).toBeFocused();
  await allNamed(comments, 3);
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await focusKept(page);
  expect(await comments.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  const more = comments.getByRole("button", { name: "Više radnji za ovaj komentar" }).first();
  await tabTo(page, more);
  await page.keyboard.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await allNamed(comments, 3);
  await page.keyboard.press("Escape");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(more).toBeFocused();

  // The next comment opens and takes the focus with it.
  await tabTo(page, comments.getByRole("button", { name: "Dalje", exact: true }).first());
  await page.keyboard.press("Enter");
  await focusKept(page);
  expect(await comments.evaluate((el) => el.contains(document.activeElement))).toBe(true);
});

test("prijedlog: Prihvati ne ostavlja fokus na praznom", async ({ page }) => {
  await openWork(page);
  const accept = page.getByRole("button", { name: "Prihvati", exact: true }).first();
  await tabTo(page, accept);
  // The card of the suggestion: the closest ancestor that holds both of its answers.
  await allNamed(accept.locator('xpath=ancestor::*[.//button[normalize-space()="Odbij"]][1]/..'), 2);
  await page.keyboard.press("Enter");
  await expect(accept).toHaveCount(0);
  await focusKept(page);
});

test("verzije: povijest se otvara, čita i zatvara samo tipkovnicom", async ({ page }) => {
  await openWork(page);
  const history = page.locator('[data-rail-open="history"]');
  await tabTo(page, history);
  await page.keyboard.press("Enter");
  const window = page.getByRole("dialog", { name: "Povijest rada" });
  const version = window.getByRole("button", { name: /^Verzija / }).first();
  await tabTo(page, version);
  await allNamed(window, 2);
  await page.keyboard.press("Enter");
  // Enter swaps the list for the version: the window is renamed and the focus stays inside it.
  const opened = page.getByRole("dialog", { name: /^Verzija / });
  const back = opened.getByRole("button", { name: "Natrag na popis" });
  await expect(back).toBeVisible();
  await allNamed(opened, 2);
  expect(await opened.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await tabTo(page, back);
  await page.keyboard.press("Enter");
  await expect(window).toBeVisible();
  expect(await window.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  await expect(history).toBeFocused();
});

/** Every control shown on the surface has an accessible name (the card's second half). */
async function allNamed(surface: Locator, least = 1) {
  const controls = surface.locator('button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex="0"], [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"]').filter({ visible: true });
  expect(await controls.count(), "controls checked").toBeGreaterThanOrEqual(least);
  for (const control of await controls.all()) {
    await expect(control, await control.evaluate((el) => el.outerHTML.slice(0, 160))).toHaveAccessibleName(/\S/u);
  }
}

const member = (givenName: string, familyName: string, written: number) => ({
  givenName, familyName, totalCodePoints: written,
  categories: ["written", "ai_transferred", "pasted", "imported", "unattributed"]
    .map((category) => ({ category, codePoints: category === "written" ? written : 0 })),
});

test("doprinos: tablica tima je na redu tipke Tab", async ({ page }) => {
  await serve(page, {
    [`/api/v1/student/assignments/${T1}/team`]: {
      state: "member", team: { teamId: "00000000-0000-4000-8000-000000000080", members: [{ givenName: "Zora", familyName: "Vukić" }, { givenName: "Ivo", familyName: "Babić" }] },
    },
    [`/api/v1/student/assignments/${T1}/team/contribution`]: {
      state: "ready", notice: "not_authorship_evidence", members: [member("Zora", "Vukić", 9000), member("Ivo", "Babić", 12)],
    },
  });
  await page.goto(`/aplikacija/student/zadatak/${T1}/moj-tim`);
  const table = page.getByTestId("contribution-table").getByRole("region");
  await tabTo(page, table);
  await expect(table).toContainText("Zora Vukić");
  await allNamed(page.getByRole("main"), 1);
});
