// OPORAVAK-SLANJA: which text is submitted when the server takes no more changes of this device, and what is said when the
// device cannot be read. The server is the VIZ "puno" scenario; its version, commits and submission are kept per test.
// Every value is invented.
import { SUBMIT_DIALOG_EVENT } from "../../../src/components/editor/commands/submit-dialog-event";
import { T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { skipGuide } from "./fixtures/guide";
import { serve, textOf, version } from "./fixtures/submission-server";
import { expect, test, type Page } from "./fixtures/test";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const MINE = "Zaključak donosi usporedbu triju oglednih gradova";
const KEEP = /^Zadrži moj tekst i predaj ga/;
const TAKE = /^Predaj verziju V\d+ s poslužitelja/;
const UNKNOWN = "Ne može se provjeriti ima li na ovom uređaju novijeg teksta.";

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const choice = (page: Page) => page.getByRole("dialog", { name: "Koji tekst predajete?" });
const confirmation = (page: Page) => page.getByRole("dialog", { name: "Predati rad?" });
const review = (page: Page) => page.getByRole("dialog", { name: "Predaj rad" });
const pick = (page: Page, name: RegExp) => choice(page).getByRole("button", { name });

/** A text the server refused stands on this device; the device's journal says so. */
async function refusedText(page: Page) {
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editorOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${MINE}`);
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toBeVisible({ timeout: 20_000 });
}
const goOn = (page: Page) => review(page).getByRole("button", { name: "Potvrdi predaju" }).click({ timeout: 20_000 });
async function askInEditor(page: Page) {
  await page.evaluate((name) => document.dispatchEvent(new CustomEvent(name, { cancelable: true })), SUBMIT_DIALOG_EVENT);
  await goOn(page);
}
/** From here on the device's own storage cannot be opened. */
const breakJournal = (page: Page) => page.evaluate(() => { indexedDB.open = () => { throw new Error("ogledni kvar"); }; });
const snap = async (page: Page, name: string) => { if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${name}.png`, animations: "disabled" }); };

test("the text of this device: one version with the note, confirmed, and only then submitted", async ({ page }) => {
  const server = await serve(page);
  await refusedText(page);
  const base = server.revision;
  await askInEditor(page);
  await expect(pick(page, KEEP)).toContainText(`V${base + 1}`);
  server.refusing = false;
  await pick(page, KEEP).dblclick();
  await expect(confirmation(page)).toBeVisible({ timeout: 30_000 });
  expect(server.commits).toHaveLength(1);
  expect(server.commits[0]).toMatchObject({ baseRevision: base, stepsNotReceived: true });
  expect(server.submitted).toEqual([]);
  await confirmation(page).getByRole("button", { name: "Predaj rad" }).dblclick();
  await expect.poll(() => server.submitted).toEqual([base + 1]);
});

// R-203: a chain the server does not take never stops the submission. The server holds no newer version here, only another chain.
for (const code of ["stale_base", "chain_conflict", "not_continuous"] as const) {
  test(`the server does not take the chain (${code}): the student keeps the text, goes on writing and submits it`, async ({ page }) => {
    const server = await serve(page);
    server.conflict = code;
    await refusedText(page);
    const base = server.revision;
    await page.getByRole("button", { name: "Odluči o razlici" }).click();
    server.refusing = false;
    await page.getByRole("dialog").getByRole("button", { name: "Zadrži tekst s ovog uređaja" }).click({ timeout: 20_000 });
    await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(1);
    expect(server.commits[0]!.baseRevision).toBe(base);
    expect(textOf(server.commits[0]!)).toContain(MINE);
    await editorOf(page).focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" i dalje pišem");
    await expect.poll(() => textOf(server.commits.at(-1)!), { timeout: 20_000 }).toContain(`${MINE} i dalje pišem`);
    await askInEditor(page);
    await confirmation(page).getByRole("button", { name: "Predaj rad" }).click({ timeout: 20_000 });
    await expect.poll(() => server.submitted).toEqual([server.revision]);
  });
}

test("the server's version: submitted after the confirmation, and the text of this device stays", async ({ page }) => {
  const server = await serve(page);
  await refusedText(page);
  await askInEditor(page);
  await pick(page, TAKE).click();
  await expect(confirmation(page).getByRole("button", { name: "Predaj rad" })).toBeFocused();
  expect(server.submitted).toEqual([]);
  await confirmation(page).getByRole("button", { name: "Natrag" }).click();
  await goOn(page);
  await pick(page, TAKE).press("Enter");
  await confirmation(page).getByRole("button", { name: "Predaj rad" }).click();
  await expect.poll(() => server.submitted).toEqual([server.revision]);
  expect(server.commits).toEqual([]);
});

test("the page is closed before and in the middle of the choice: nothing is submitted, the text and the choice stay", async ({ page }) => {
  const server = await serve(page);
  await refusedText(page);
  await askInEditor(page);
  await expect(choice(page)).toBeVisible();
  await page.reload();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toBeVisible({ timeout: 20_000 });
  await askInEditor(page);
  server.hang = true;
  await pick(page, KEEP).click();
  await expect.poll(() => server.waiting).toBeGreaterThan(0);
  server.hang = false;
  await page.reload();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toBeVisible({ timeout: 20_000 });
  await askInEditor(page);
  await expect(pick(page, KEEP)).toBeVisible();
  expect(server.submitted).toEqual([]);
  expect(server.commits).toEqual([]);
});

test("words written just before the choice: the dialog says it was not applied, and the repeated choice sends them too", async ({ page }) => {
  const server = await serve(page);
  await refusedText(page);
  const base = server.revision;
  await askInEditor(page);
  await expect(pick(page, KEEP)).toBeVisible();
  server.refusing = false;
  // Keep the last edit pending when the choice checks the server revision. A timer can
  // miss that window on a busy runner. The original fake still answers the request.
  const type = (text: string) => editorOf(page).evaluate((el, value) => {
    const { commands } = (el as unknown as { editor: { commands: { insertContent: (text: string) => boolean } } }).editor;
    return commands.insertContent(value);
  }, text);
  await page.route("**/api/v1/evidence/open", async (route) => {
    expect(await type("!")).toBe(true);
    await route.fallback();
  }, { times: 1 });
  expect(await type(" kraj")).toBe(true);
  await pick(page, KEEP).click();
  await expect(choice(page).getByRole("alert")).toHaveText("Odluka nije primijenjena. Tekst je ostao kakav je bio. Pokušajte ponovno.");
  expect(server.commits).toEqual([]);
  expect(server.submitted).toEqual([]);
  await expect(async () => {
    if (await choice(page).isVisible()) await pick(page, KEEP).click({ timeout: 1_000 });
    await expect(confirmation(page)).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  expect(server.commits).toHaveLength(1);
  expect(server.commits[0]).toMatchObject({ baseRevision: base, stepsNotReceived: true });
  expect(textOf(server.commits[0]!)).toContain(`${MINE} kraj!`);
  await confirmation(page).getByRole("button", { name: "Predaj rad" }).click();
  await expect.poll(() => server.submitted).toEqual([base + 1]);
});

test("another device saved a newer version: it is not replaced, and the choice is about that version", async ({ page }) => {
  const server = await serve(page);
  await refusedText(page);
  await askInEditor(page);
  await expect(choice(page)).toBeVisible();
  server.revision += 1;
  server.document = version("Novija rečenica s drugog uređaja");
  server.head = { headSegmentHash: "b".repeat(64), lastSequenceTo: 90 };
  server.refusing = false;
  await pick(page, KEEP).click();
  await expect(choice(page).getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await expect(pick(page, TAKE)).toContainText(`V${server.revision}`);
  await expect(pick(page, KEEP)).toBeFocused();
  expect(server.commits).toEqual([]);
  expect(server.submitted).toEqual([]);
});

test("step 4 in a second tab: the choice opens the work and asks there; nothing is sent from the step", async ({ page, context }) => {
  const server = await serve(page);
  await refusedText(page);
  const second = await context.newPage();
  await server.attach(second);
  await second.goto(`${WORK}/predaja/slanje`);
  await second.locator("main").getByRole("button", { name: "Predaj rad", exact: true }).click({ timeout: 20_000 });
  await expect(pick(second, TAKE)).toBeVisible();
  // The first tab closes, so the second one may write the work.
  await page.close();
  await pick(second, KEEP).click();
  await expect(second).toHaveURL(new RegExp(`/radni-prostor/${T1}$`));
  // This tab sends the text once by itself as it takes over the work; the choice is made after the server refused that too.
  await expect.poll(() => server.refused, { timeout: 20_000 }).toBe(2);
  await goOn(second);
  await expect(pick(second, KEEP)).toBeVisible();
  server.refusing = false;
  await pick(second, KEEP).click();
  await expect(confirmation(second)).toBeVisible({ timeout: 30_000 });
  expect(server.commits).toHaveLength(1);
  expect(server.commits[0]).toMatchObject({ stepsNotReceived: true });
  expect(server.submitted).toEqual([]);
});

test("two tabs on one work: the one that does not write sends nothing and says so", async ({ page, context }) => {
  const server = await serve(page);
  await refusedText(page);
  const second = await context.newPage();
  await server.attach(second);
  await second.goto(WORK);
  await expect(second.locator(".ProseMirror").first()).toBeVisible({ timeout: 20_000 });
  await askInEditor(second);
  server.refusing = false;
  await pick(second, KEEP).click();
  await expect(choice(second).getByRole("alert")).toBeVisible({ timeout: 20_000 });
  expect(server.commits).toEqual([]);
  expect(server.submitted).toEqual([]);
});

for (const width of [390, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`both dialogs fit and pass axe (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize(width === 390 ? { width, height: 844 } : { width, height: 900 });
      const server = await serve(page);
      await refusedText(page);
      await setTheme(page, theme);
      // The window comes in with a short fade; its contrast is measured once it stands.
      const still = (dialog: ReturnType<typeof choice>) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await askInEditor(page);
      await expect(pick(page, KEEP)).toBeVisible();
      await still(choice(page));
      await axe(page, test.info(), `koji-tekst-predajete-${width}-${theme}`);
      await fits();
      expect(await page.evaluate(cssTies), "one CSS rule per property").toEqual([]);
      await snap(page, `b-${width}-${theme}`);
      await choice(page).getByRole("button", { name: "Natrag" }).click();
      await breakJournal(page);
      await goOn(page);
      await expect(confirmation(page)).toContainText(UNKNOWN);
      await still(confirmation(page));
      await axe(page, test.info(), `provjera-nije-moguca-${width}-${theme}`);
      await fits();
      expect(await page.evaluate(cssTies), "one CSS rule per property").toEqual([]);
      await snap(page, `c-${width}-${theme}`);
      await confirmation(page).getByRole("button", { name: `Predaj verziju V${server.revision}` }).click();
      await expect.poll(() => server.submitted).toEqual([server.revision]);
    });
  }
}
