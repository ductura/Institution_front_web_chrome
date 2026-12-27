// OPORAVAK-SLANJA: the texts of this device in "Povijest rada" once the work is submitted elsewhere, once the session ends
// in another tab, and in a second tab of the same work. Every value is invented.
import { fakeBlock, fakeDocument } from "../src/host/student/time-machine/fake-port";
import { T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { serve } from "./fixtures/submission-server";
import { expect, test, type Page } from "./fixtures/test";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const MINE = "Zaključak donosi usporedbu triju oglednih gradova";
const OLDER = "Ogledni odlomak starije verzije.";
const ELSEWHERE = "Kopije teksta s ovog uređaja možete otvoriti u kartici u kojoj je rad već otvoren.";
const FAILED = /trenutačno nije moguće pročitati/u;

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const history = (page: Page) => page.getByRole("dialog", { name: "Povijest rada" });
const copyRow = (page: Page) => history(page).getByRole("button", { name: /^Kopija teksta s ovog uređaja/u });
const list = (page: Page) => history(page).locator("#work-history-list");

test.use({ deviceScaleFactor: process.env.SNIMKE ? 2 : 1 });

/** A text the server refused stands on this device, and its choice is open. */
async function choosing(page: Page) {
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editorOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${MINE}`);
  await page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });
}
/** The author takes the server's version, so the text of this device is a copy. */
async function replaced(page: Page) {
  const server = await serve(page);
  await choosing(page);
  const take = page.getByRole("button", { name: "Uzmi verziju s poslužitelja" });
  await expect(take).toBeEnabled({ timeout: 20_000 });
  server.refusing = false;
  await take.click();
  await expect(take).toHaveCount(0, { timeout: 20_000 });
  await expect(editorOf(page)).not.toContainText(MINE, { timeout: 20_000 });
  return server;
}
/** The session ends in another tab of the same person, as its sign-out says it. */
async function endElsewhere(page: Page, attach: (page: Page) => Promise<void>) {
  const other = await page.context().newPage();
  await attach(other);
  await other.goto("/aplikacija/student/moji-zadaci");
  await other.evaluate(() => {
    const { tag } = JSON.parse(localStorage.getItem("ductus-session-current")!) as { tag: string };
    localStorage.setItem("ductus-session-ended", JSON.stringify([tag]));
    new BroadcastChannel("ductus-session-end").postMessage(tag);
  });
}

for (const width of [1440, 390]) {
  test(`a kept text of a submitted work without a receipt is listed and read (${width})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 900 });
    const shot = async (name: string) => {
      if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${name}-${width}-tamna.png`, animations: "disabled" });
    };
    const server = await serve(page);
    await choosing(page);
    // The choice is written on this device; the page closes before the text is sent.
    const keep = page.getByRole("button", { name: "Zadrži moj tekst" });
    await expect(keep).toBeEnabled({ timeout: 20_000 });
    await page.route("**/api/v1/evidence/commit**", () => undefined);
    await keep.click();
    await expect(keep).toHaveCount(0, { timeout: 20_000 });
    server.closed = true;
    server.revision += 1;
    await page.goto(`${WORK}?povijest=1`);
    await expect(copyRow(page)).toHaveCount(1, { timeout: 20_000 });
    await expect(copyRow(page)).toContainText(/Tekst koji ste zadržali .+\. Ovaj uređaj nema potvrdu da je ušao u predani rad\./u);
    await expect(list(page)).toBeVisible({ timeout: 20_000 });
    await setTheme(page, "dark");
    await axe(page, test.info(), `zadrzani-popis-${width}`);
    await shot("1-povijest-rada");
    await copyRow(page).click();
    const opened = page.getByRole("dialog", { name: /^Kopija teksta s ovog uređaja/u });
    await expect(opened).toContainText(MINE);
    await axe(page, test.info(), `zadrzani-otvoren-${width}`);
    await shot("2-otvoren-tekst");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(server.commits).toEqual([]);
  });
}

/** The author keeps the text of this device; `lost`: the server took it, and its answer did not come. Then the work is submitted elsewhere. */
async function keptThenSubmitted(page: Page, { lost = false, later = "" }) {
  const server = await serve(page);
  await choosing(page);
  const keep = page.getByRole("button", { name: "Zadrži moj tekst" });
  await expect(keep).toBeEnabled({ timeout: 20_000 });
  let taken: string | null = null;
  await page.route("**/api/v1/evidence/commit**", (route) => { taken ??= (route.request().postDataJSON() as { document: string }).document; });
  await keep.click();
  await expect(keep).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(() => taken, { timeout: 20_000 }).not.toBeNull();
  if (later !== "") {
    await editorOf(page).focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(later);
    // Written on this device as a second change behind the unanswered one.
    await expect.poll(() => page.evaluate(async () => {
      const name = (await indexedDB.databases()).find((one) => one.name?.startsWith("ductus-journal-v1-"))!.name!;
      const db = await new Promise<IDBDatabase>((done) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); });
      const rows = await new Promise<number>((done) => { const count = db.transaction("pending").objectStore("pending").count(); count.onsuccess = () => done(count.result); });
      db.close();
      return rows;
    }), { timeout: 20_000 }).toBe(2);
  }
  if (lost) server.document = taken!;
  server.closed = true;
  server.revision += 1;
  await page.goto(`${WORK}?povijest=1`);
  await expect(list(page)).toBeVisible({ timeout: 20_000 });
}

test("the server took the kept text and its answer was lost: the submitted text is not listed again", async ({ page }) => {
  test.slow();
  await keptThenSubmitted(page, { lost: true });
  await expect(page.locator(".ProseMirror").first()).toContainText(MINE);
  await expect(copyRow(page)).toHaveCount(0);
});

test("what was written after the choice stands in the listed text", async ({ page }) => {
  test.slow();
  const LATER = "Dopisano nakon odluke";
  await keptThenSubmitted(page, { later: ` ${LATER}.` });
  await copyRow(page).click();
  await expect(page.getByRole("dialog", { name: /^Kopija teksta s ovog uređaja/u })).toContainText(LATER);
});

for (const what of ["copy", "version"] as const) {
  test(`the session ends in another tab: the opened ${what} goes from the screen`, async ({ page }) => {
    test.slow();
    const server = await replaced(page);
    await page.route(/\/versions(-v2)?(\?|$)/u, (route) => route.fulfill({ json: { nextBeforeRevision: null, versions: [
      { kind: "checkpoint", revision: 1, savedMinute: "2026-11-02T10:00:00.000Z" }, { kind: "checkpoint", revision: 2, savedMinute: "2026-11-03T10:00:00.000Z" },
    ] } }));
    await page.route(/\/versions\/\d+$/u, (route) => route.fulfill({ json: { revision: Number(route.request().url().split("/").at(-1)), document: fakeDocument([fakeBlock(1, OLDER)]) } }));
    await page.goto(`${WORK}?povijest=1`);
    await expect(copyRow(page)).toHaveCount(1, { timeout: 20_000 });
    await expect(list(page)).toBeVisible({ timeout: 20_000 });
    if (what === "copy") await copyRow(page).click();
    else await history(page).getByRole("button", { name: /^Verzija 1/u }).click();
    const text = page.getByRole("dialog").getByText(what === "copy" ? MINE : OLDER).first();
    await expect(text).toBeVisible({ timeout: 20_000 });
    await endElsewhere(page, server.attach);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(what === "copy" ? MINE : OLDER)).toHaveCount(0);
    await expect(page.getByText("Prijava više ne vrijedi").first()).toBeVisible();
  });
}

test("a second tab of the work speaks of the copies only when this device has some", async ({ page, context }) => {
  test.slow();
  const server = await serve(page);
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  const second = await context.newPage();
  await server.attach(second);
  await second.goto(`${WORK}?povijest=1`);
  await expect(list(second)).toBeVisible({ timeout: 20_000 });
  await expect(second.getByText(FAILED)).toHaveCount(0);
  await expect(second.getByText(ELSEWHERE)).toHaveCount(0);
  await second.close();

  await page.close();
  const first = await context.newPage();
  await replaced(first);
  const again = await context.newPage();
  await server.attach(again);
  await again.goto(`${WORK}?povijest=1`);
  await expect(again.getByText(ELSEWHERE)).toBeVisible({ timeout: 20_000 });
  await expect(again.getByText(FAILED)).toHaveCount(0);
  await expect(copyRow(again)).toHaveCount(0);
});
