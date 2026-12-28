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
const COURSES = "/aplikacija/student/moji-kolegiji";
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

/** A link of the app: the page is changed without a reload. */
const follow = (page: Page, to: string) => page.evaluate((href) => { const link = document.createElement("a"); link.href = href; document.body.append(link); link.click(); link.remove(); }, to);

/** The work is opened from "Moji zadaci" without a reload, so Back stays inside the app. */
async function openFromTasks(page: Page) {
  const server = await serve(page);
  server.refusing = false;
  await page.goto(TASKS);
  // The list is drawn by the live app; a link clicked before that loads the whole page, and Back would unload it.
  await expect(page.getByRole("region", { name: "Popis zadataka" }).getByRole("listitem").first()).toBeVisible({ timeout: 20_000 });
  await follow(page, WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return server;
}
async function typeLast(page: Page) {
  await editorOf(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${LAST}`);
}
async function typeOnlyInTheSheet(page: Page) {
  await fullDisk(page, true);
  await typeLast(page);
  await expect(page.locator("body")).toContainText("pa se promjene više ne spremaju", { timeout: 20_000 });
}
async function lastWordsOnlyInTheSheet(page: Page) {
  await openFromTasks(page);
  await typeOnlyInTheSheet(page);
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

test("the save can be tried again from the question: it says when the text is still not saved, and goes on once it is", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await leaveByLink(page);
  const again = question(page).getByRole("button", { name: t.again });
  await again.click();
  await expect(question(page).getByRole("status")).toHaveText(t.againFailed);
  await expect(page).toHaveURL(new RegExp(`${WORK}$`));
  await fullDisk(page, false);
  await again.click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await page.goto(WORK);
  await expect(editorOf(page)).toContainText(LAST, { timeout: 20_000 });
});

test("while the save is tried again, the question says so", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await leaveByLink(page);
  await expect(question(page)).toBeVisible();
  await fullDisk(page, false);
  // A transaction of the test holds the device's databases, so the save waits its turn.
  await page.evaluate(async () => {
    const w = window as unknown as { held?: boolean };
    w.held = true;
    for (const { name } of await indexedDB.databases()) await new Promise<void>((taken, failed) => {
      const open = indexedDB.open(name!);
      open.onerror = () => failed(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const names = [...db.objectStoreNames];
        if (names.length === 0) { db.close(); taken(); return; }
        const store = db.transaction(names, "readwrite").objectStore(names[0]!);
        const keep = () => { store.count().onsuccess = () => { taken(); if (w.held) keep(); else db.close(); }; };
        keep();
      };
    });
  });
  await question(page).getByRole("button", { name: t.again }).click();
  await expect(question(page).getByRole("status")).toHaveText(t.saving);
  if (process.env.SNIMKE) for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await setTheme(page, "dark");
    await page.screenshot({ path: `${process.env.SNIMKE}/spremam-${width}-dark.png`, animations: "disabled" });
  }
  await page.evaluate(() => { (window as unknown as { held?: boolean }).held = false; });
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
});

test("a step the browser did not carry out is asked about again", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  const back = await backButton(page);
  await back.press();
  await back.shows(true);
  await page.evaluate(() => {
    const failed = () => Promise.reject(new DOMException("ogledni kvar", "InvalidStateError"));
    Object.assign((window as unknown as { navigation: object }).navigation, { traverseTo: () => ({ committed: failed(), finished: failed() }) });
  });
  await question(page).getByRole("button", { name: t.leave }).click();
  await back.shows(false);
  await page.evaluate(() => { delete (window as unknown as { navigation: { traverseTo?: unknown } }).navigation.traverseTo; });
  await back.press();
  await back.shows(true);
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

/**
 * Back as the browser's own button does it. The page is read past Playwright, whose own reads count as the student's
 * click: without a click or a key in between, the browser does not let the page stop a second Back. `by`: steps in the
 * history, as from the list under the button; 1 is Forward.
 */
async function backButton(page: Page, by = -1) {
  const cdp = await page.context().newCDPSession(page);
  const { currentIndex, entries } = await cdp.send("Page.getNavigationHistory");
  const read = async (expression: string): Promise<unknown> =>
    (await cdp.send("Runtime.evaluate", { expression, returnByValue: true, userGesture: false })).result.value;
  await read(`window.stoppable = []; navigation.addEventListener("navigate", (event) => { if (event.navigationType === "traverse") stoppable.push(event.cancelable); }); 0`);
  return {
    read,
    press: () => cdp.send("Page.navigateToHistoryEntry", { entryId: entries[currentIndex + by]!.id }),
    /** The length of the history and the place in it. */
    place: async () => { const now = await cdp.send("Page.getNavigationHistory"); return [now.entries.map(({ url }) => new URL(url).pathname), now.currentIndex]; },
    /** The question is open or not, and the address and the sheet are the work's. */
    shows: (open: boolean) => expect.poll(() => read(`[document.querySelector("[data-leave-work]") !== null, location.pathname, document.querySelector(".ProseMirror")?.textContent.includes(${JSON.stringify(LAST)})]`))
      .toEqual([open, WORK, true]),
    stoppable: () => read("stoppable"),
  };
}

for (const escape of [false, true]) test(`Back pressed again ${escape ? "after Escape" : "over the question"}: the sheet stays and the question is there`, async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  const back = await backButton(page);
  await back.press();
  await back.shows(true);
  // Each Back that cannot be stopped is one step away and one step home.
  for (const seen of [[true, false, true], [true, false, true, false, true]]) {
    if (escape) {
      await page.keyboard.press("Escape");
      await back.shows(false);
    }
    await back.press();
    await expect.poll(async () => (await back.stoppable() as boolean[]).length).toBe(seen.length);
    await back.shows(true);
    expect((await back.stoppable() as boolean[])[1], "the browser did not let the second step be stopped").toBe(false);
  }
  if (process.env.SNIMKE && !escape) for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await setTheme(page, "dark");
    await page.screenshot({ path: `${process.env.SNIMKE}/ponovni-natrag-${width}-dark.png`, animations: "disabled" });
  }
  await question(page).getByRole("button", { name: t.stay }).click();
  await expect(question(page)).toHaveCount(0);
  await back.press();
  await question(page).getByRole("button", { name: t.leave }).click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await expect(editorOf(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Popis zadataka" })).toBeVisible();
});

for (const [name, by, to] of [["two steps back", -2, COURSES], ["Forward", 1, TASKS]] as const) {
  test(`${name}, pressed again: the sheet stays, the history is as it was, and leaving goes there`, async ({ page }) => {
    await openFromTasks(page);
    if (by === 1) {
      await follow(page, TASKS);
      await expect(editorOf(page)).toHaveCount(0);
      await page.evaluate(() => history.back());
    } else {
      // "Moji zadaci" is one step back; the courses stand before it.
      await follow(page, COURSES);
      await expect(page).toHaveURL(new RegExp(`${COURSES}$`));
      await follow(page, TASKS);
      await expect(page.getByRole("region", { name: "Popis zadataka" })).toBeVisible();
      await follow(page, WORK);
    }
    await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
    await typeOnlyInTheSheet(page);
    const button = await backButton(page, by);
    const before = await button.place();
    await button.press();
    await button.shows(true);
    await button.press();
    await expect.poll(button.stoppable).toEqual([true, false, true]);
    await button.shows(true);
    expect(await button.place()).toEqual(before);
    await question(page).getByRole("button", { name: t.leave }).click();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await expect(editorOf(page)).toHaveCount(0);
  });
}

test("the student stays after Back pressed again: a reload opens the same work, and Back leads to the same page", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  const back = await backButton(page);
  const before = await back.place();
  await back.press();
  await back.shows(true);
  await back.press();
  await expect.poll(back.stoppable).toEqual([true, false, true]);
  await back.shows(true);
  await question(page).getByRole("button", { name: t.stay }).click();
  await back.shows(false);
  expect(await back.place()).toEqual(before);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  expect(await back.place()).toEqual(before);
  await back.press();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await expect(page.getByRole("region", { name: "Popis zadataka" })).toBeVisible();
});

test("the session ends in another tab while the question stands: no text is left, and Back is free", async ({ page }) => {
  const server = await openFromTasks(page);
  await typeOnlyInTheSheet(page);
  const back = await backButton(page);
  await back.press();
  await back.shows(true);
  await back.press();
  await expect.poll(back.stoppable).toEqual([true, false, true]);
  await back.shows(true);
  const other = await page.context().newPage();
  await server.attach(other);
  await other.goto(TASKS);
  await other.evaluate(() => {
    const { tag } = JSON.parse(localStorage.getItem("ductus-session-current")!) as { tag: string };
    localStorage.setItem("ductus-session-ended", JSON.stringify([tag]));
    new BroadcastChannel("ductus-session-end").postMessage(tag);
  });
  await expect(page.getByText("Prijava više ne vrijedi").first()).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await expect(page.getByText(LAST)).toHaveCount(0);
  await back.press();
  await expect.poll(() => back.read("location.pathname")).toBe(TASKS);
});

test("Back pressed again once the storage works: the last words are kept and the step goes on", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  const back = await backButton(page);
  await back.press();
  await back.shows(true);
  await page.keyboard.press("Escape");
  await back.shows(false);
  await back.read("window.pun = false");
  await back.press();
  await expect.poll(() => back.read(`[location.pathname, document.querySelector(".ProseMirror") === null]`)).toEqual([TASKS, true]);
  expect((await back.stoppable() as boolean[])[1]).toBe(false);
  await expect(question(page)).toHaveCount(0);
  await page.goto(WORK);
  await expect(editorOf(page)).toContainText(LAST, { timeout: 20_000 });
});

test("Forward inside the app asks the same", async ({ page }) => {
  await openFromTasks(page);
  await leaveByLink(page);
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
  await page.evaluate(() => history.back());
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await typeOnlyInTheSheet(page);
  await page.evaluate(() => history.forward());
  await expect(question(page)).toContainText(t.unsaved);
  await question(page).getByRole("button", { name: t.leave }).click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
});

test("Back after the work was loaded whole: the browser asks, and the work stays", async ({ page }) => {
  (await serve(page)).refusing = false;
  await page.goto(TASKS);
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await typeOnlyInTheSheet(page);
  const asked = page.waitForEvent("dialog");
  await page.evaluate(() => { setTimeout(() => history.back()); });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(page).toHaveURL(new RegExp(`${WORK}$`));
  await expect(editorOf(page)).toContainText(LAST);
});

test("a command of the editor's search (Ctrl+K) that leaves the work asks the same", async ({ page }) => {
  await lastWordsOnlyInTheSheet(page);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Svi alati" }).getByRole("option", { name: /^Novi rad/u }).click();
  await expect(question(page)).toContainText(t.unsaved);
  await question(page).getByRole("button", { name: t.leave }).click();
  await expect(page).toHaveURL(new RegExp(`${TASKS}$`));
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
