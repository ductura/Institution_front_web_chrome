// OPORAVAK-SLANJA: leaving the open work by a link or by Back while the device's storage refuses writes (a full disk).
// Every value is invented.
import { readFile } from "node:fs/promises";

import { messagesHr } from "../../../locales/hr";
import { leaveWorkText as t } from "../src/host/editor/leave-work/messages.hr";
import { T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { skipGuide } from "./fixtures/guide";
import { serve } from "./fixtures/submission-server";
import { expect, test, type Page } from "./fixtures/test";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const TASKS = "/aplikacija/student/moji-zadaci";
const LAST = "Zadnja rečenica postoji samo u uređivaču";

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const question = (page: Page) => page.getByRole("dialog", { name: t.title });
const leaveByLink = (page: Page) => page.locator(`a[href="${TASKS}"]:visible`).first().click();
/** While `window.pun` is set, every write to the device's storage fails as on a full disk. */
const fullDisk = (page: Page, full: boolean) => page.evaluate((now) => {
  const w = window as unknown as { pun?: boolean };
  if (w.pun === undefined) for (const name of ["add", "put"] as const) {
    const write = IDBObjectStore.prototype[name];
    IDBObjectStore.prototype[name] = function (this: IDBObjectStore, ...args: Parameters<typeof write>) {
      if (w.pun) throw new DOMException("ogledni kvar", "QuotaExceededError");
      return write.apply(this, args);
    };
  }
  w.pun = now;
}, full);

/** The work is opened from "Moji zadaci" without a reload, so Back stays inside the app. */
async function openFromTasks(page: Page) {
  const server = await serve(page);
  server.refusing = false;
  await page.goto(TASKS);
  await page.evaluate((href) => { const link = document.createElement("a"); link.href = href; document.body.append(link); link.click(); link.remove(); }, WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return server;
}
async function typeLast(page: Page) {
  await editorOf(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${LAST}`);
}
async function lastWordsOnlyInTheSheet(page: Page) {
  const server = await openFromTasks(page);
  await fullDisk(page, true);
  await typeLast(page);
  await expect(page.locator("body")).toContainText("pa se promjene više ne spremaju", { timeout: 20_000 });
  return server;
}

test("a link: the student is told, can take the text, stay, or leave", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await leaveByLink(page);
  await expect(question(page)).toContainText(t.unsaved);
  await expect(page).toHaveURL(new RegExp(`${WORK}$`));
  const download = page.waitForEvent("download");
  await question(page).getByRole("button", { name: messagesHr.editor.exportText }).click();
  expect(await readFile(await (await download).path(), "utf8")).toContain(LAST);
  await question(page).getByRole("button", { name: t.stay }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(editorOf(page)).toContainText(LAST);
  await leaveByLink(page);
  await question(page).getByRole("button", { name: t.leave }).click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
});

test("Back inside the app asks the same, and goes where it was going once the student leaves", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await page.evaluate(() => history.back());
  await expect(question(page)).toContainText(t.unsaved);
  await expect(page).toHaveURL(new RegExp(`${WORK}$`));
  await page.keyboard.press("Escape");
  await expect(question(page)).toHaveCount(0);
  await expect(editorOf(page)).toContainText(LAST);
  await editorOf(page).click();
  await page.evaluate(() => history.back());
  await question(page).getByRole("button", { name: t.leave }).click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await expect(editorOf(page)).toHaveCount(0);
});

test("the storage works again: the last words are kept and nobody is asked", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await fullDisk(page, false);
  await leaveByLink(page);
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await expect(question(page)).toHaveCount(0);
  await page.goto(WORK);
  await expect(editorOf(page)).toContainText(LAST, { timeout: 20_000 });
});

test("a step right after typing waits for the save and is not asked about", async ({ page }) => {
  await openFromTasks(page);
  await typeLast(page);
  await leaveByLink(page);
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await page.goto(WORK);
  await expect(editorOf(page)).toContainText(LAST, { timeout: 20_000 });
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) for (const theme of ["dark", "light"] as const) {
  test(`the question is accessible at ${width}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await lastWordsOnlyInTheSheet(page);
    await setTheme(page, theme);
    await page.evaluate(() => history.back());
    await expect(question(page)).toBeVisible();
    await expect(question(page).getByRole("button", { name: t.stay })).toBeInViewport();
    await axe(page, test.info(), `odlazak-iz-rada-${width}-${theme}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(cssTies), "one CSS rule per property").toEqual([]);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/pitanje-${width}-${theme}.png`, animations: "disabled" });
  });
}
