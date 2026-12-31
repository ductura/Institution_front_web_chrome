// OPORAVAK-SLANJA: before a submission the open sheet is compared with what the device and the server hold. The device's
// storage refuses writes here (a full disk); reads still answer. Every value is invented.
import { readFile } from "node:fs/promises";

import { messagesHr } from "../../../locales/hr";
import { SUBMIT_DIALOG_EVENT } from "../../../src/components/editor/commands/submit-dialog-event";
import { T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { pickAllTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { serve, version } from "./fixtures/submission-server";
import { expect, test, type Page } from "./fixtures/test";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const FIRST = "Prva rečenica stigla je na poslužitelj";
const LAST = "Zadnja rečenica postoji samo u uređivaču";

const UNKEPT = "Zadnje promjene iz otvorenog rada nisu spremljene";
const serverText = (server: { document: string }) => Buffer.from(server.document, "base64").toString("utf8");

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const confirmation = (page: Page) => page.getByRole("dialog", { name: "Predati rad?" });
const type = async (page: Page, text: string) => { await editorOf(page).focus(); await page.keyboard.press("Control+End"); await page.keyboard.type(`. ${text}`); };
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

/** V<n> is confirmed with FIRST; LAST is typed while nothing can be written, so only the open sheet holds it. */
async function lastWordsOnlyInTheSheet(page: Page, document?: string) {
  const server = await serve(page);
  if (document !== undefined) server.document = document;
  server.refusing = false;
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await type(page, FIRST);
  await expect.poll(() => serverText(server), { timeout: 20_000 }).toContain(FIRST);
  await expect(page.getByText("Spremljeno na poslužitelju").first()).toBeAttached({ timeout: 20_000 });
  await fullDisk(page, true);
  await type(page, LAST);
  await expect(page.locator("body")).toContainText("pa se promjene više ne spremaju", { timeout: 20_000 });
  return server;
}
async function askToSubmit(page: Page) {
  await page.evaluate((name) => document.dispatchEvent(new CustomEvent(name, { cancelable: true })), SUBMIT_DIALOG_EVENT);
  await page.getByRole("dialog", { name: "Predaj rad" }).getByRole("button", { name: "Potvrdi predaju" }).click({ timeout: 20_000 });
}

/** V<n> is on the server, LAST is not; nothing was submitted yet. */
const notYet = (server: Awaited<ReturnType<typeof serve>>) => {
  expect(serverText(server)).not.toContain(LAST);
  expect(server.submitted).toEqual([]);
};

test("the last words are only in the sheet: the student is told, can export them, and V<n> goes only by their choice", async ({ page }) => {
  const server = await lastWordsOnlyInTheSheet(page);
  await askToSubmit(page);
  await expect(confirmation(page)).toContainText(UNKEPT);
  notYet(server);
  const download = page.waitForEvent("download");
  await confirmation(page).getByRole("button", { name: messagesHr.editor.exportText }).click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(file).toContain(FIRST);
  expect(file).toContain(LAST);
  await confirmation(page).getByRole("button", { name: `Predaj verziju V${server.revision}` }).click();
  await expect.poll(() => server.submitted).toEqual([server.revision]);
});

test("cancelling keeps the last words in the sheet and reopening requires a fresh choice of the confirmed version", async ({ page }) => {
  const server = await lastWordsOnlyInTheSheet(page);
  const { revision, document } = server;
  const submit = confirmation(page).getByRole("button", { name: `Predaj verziju V${revision}`, exact: true });
  await askToSubmit(page);
  await expect(confirmation(page)).toContainText(UNKEPT);
  await expect(submit).toBeVisible();
  await confirmation(page).getByRole("button", { name: "Natrag" }).click();
  const review = page.getByRole("dialog", { name: "Predaj rad" });
  await review.getByRole("button", { name: "Odustani" }).click();
  await expect(review).toBeHidden();
  await expect(editorOf(page)).toContainText(`${FIRST}. ${LAST}`);
  notYet(server);

  await askToSubmit(page);
  await expect(confirmation(page)).toContainText(UNKEPT);
  await expect(editorOf(page)).toContainText(`${FIRST}. ${LAST}`);
  notYet(server);
  await submit.click();
  await expect.poll(() => server.submitted).toEqual([revision]);
  expect(server.document).toBe(document);
});

test("the exported text has the footnotes and the tables of the sheet, from the toolbar and from the warning alike", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page, version("Uvod s bilješkom", [{ type: "footnote", text: "Ogledna bilješka" }], [
    { type: "table", id: "10000000-0000-4000-8000-000000000002", header: true, stripes: false, landscape: false, rows: [["Grad", "Broj"], ["Ogledni grad", "12"]], title: "Ogledni podaci", source: "ogledni popis" },
    { type: "paragraph", id: "10000000-0000-4000-8000-000000000003", children: [{ type: "text", text: "Kraj", marks: [] }] },
  ]));
  const saved = async (press: () => Promise<void>) => {
    const download = page.waitForEvent("download");
    await press();
    return readFile(await (await download).path(), "utf8");
  };
  await pickAllTool(page, /^Izvoz rada\b/u);
  const menu = page.getByRole("dialog", { name: "Izvoz rada", exact: true });
  const fromToolbar = await saved(() => menu.getByRole("button", { name: /^Običan tekst/u }).click());
  if (await menu.isVisible()) await page.keyboard.press("Escape");
  await askToSubmit(page);
  const file = await saved(() => confirmation(page).getByRole("button", { name: messagesHr.editor.exportText }).click());
  expect(file).toBe(`Uvod s bilješkom[1]\n\nTablica 1. Ogledni podaci\nGrad\tBroj\nOgledni grad\t12\nIzvor: ogledni popis\n\nKraj. ${FIRST}. ${LAST}\n\n[1] Ogledna bilješka`);
  expect(fromToolbar).toBe(file);
});

test("while the work is read before the confirmation, the dialog says so and takes no second press", async ({ page }) => {
  const server = await lastWordsOnlyInTheSheet(page);
  await page.evaluate((name) => document.dispatchEvent(new CustomEvent(name, { cancelable: true })), SUBMIT_DIALOG_EVENT);
  const dialog = page.getByRole("dialog", { name: "Predaj rad" });
  const go = dialog.getByRole("button", { name: "Potvrdi predaju" });
  await expect(go).not.toHaveAttribute("aria-disabled", "true", { timeout: 20_000 });
  server.hang = true;
  await go.click();
  await expect(dialog.getByRole("status").filter({ hasText: "Učitavam stanje rada s poslužitelja." })).toBeVisible();
  await expect(go).toHaveAttribute("aria-busy", "true");
  await expect(go).toHaveAttribute("aria-disabled", "true");
  await expect.poll(() => server.waiting).toBe(1);
  notYet(server);
});

test("the storage works again before the submission: the last words are saved, sent and submitted without a warning", async ({ page }) => {
  const server = await lastWordsOnlyInTheSheet(page);
  const base = server.revision;
  await fullDisk(page, false);
  await askToSubmit(page);
  await expect(confirmation(page)).toBeVisible();
  await expect(confirmation(page)).not.toContainText(UNKEPT);
  await confirmation(page).getByRole("button", { name: "Predaj rad" }).click();
  await expect.poll(() => server.submitted, { timeout: 25_000 }).toEqual([base + 1]);
  expect(serverText(server)).toContain(LAST);
});

test("the storage works again after the warning: the agreement to V<n> no longer stands", async ({ page }) => {
  const server = await lastWordsOnlyInTheSheet(page);
  const base = server.revision;
  await askToSubmit(page);
  await expect(confirmation(page)).toContainText(UNKEPT);
  await fullDisk(page, false);
  await confirmation(page).getByRole("button", { name: `Predaj verziju V${base}` }).click();
  await expect(confirmation(page)).not.toContainText(UNKEPT);
  expect(server.submitted).toEqual([]);
  await confirmation(page).getByRole("button", { name: "Predaj rad" }).click();
  await expect.poll(() => server.submitted, { timeout: 25_000 }).toEqual([base + 1]);
  expect(serverText(server)).toContain(LAST);
});

for (const width of [390, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the warning fits and passes axe (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await lastWordsOnlyInTheSheet(page);
      await setTheme(page, theme);
      await askToSubmit(page);
      await expect(confirmation(page)).toContainText(UNKEPT);
      await confirmation(page).evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      await axe(page, test.info(), `tekst-samo-u-uredivacu-${width}-${theme}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(cssTies), "one CSS rule per property").toEqual([]);
      if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/upozorenje-${width}-${theme}.png`, animations: "disabled" });
    });
  }
}
