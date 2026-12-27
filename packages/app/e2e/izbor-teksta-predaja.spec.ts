// OPORAVAK-SLANJA: which text is submitted when the server takes no more changes of this device, and what is said when the
// device cannot be read. The server is the VIZ "puno" scenario; its version, commits and submission are kept per test.
// Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SUBMIT_DIALOG_EVENT } from "../../../src/components/editor/commands/submit-dialog-event";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const WORK = `/aplikacija/student/radni-prostor/${T1}`;
const START = "Zajednički početak";
const MINE = "Zaključak donosi usporedbu triju oglednih gradova";
const KEEP = /^Zadrži moj tekst i predaj ga/;
const TAKE = /^Predaj verziju V\d+ s poslužitelja/;
const UNKNOWN = "Ne može se provjeriti ima li na ovom uređaju novijeg teksta.";

const version = (first: string) => {
  const doc = structuredClone(FIXTURE_V4) as { nodes: Record<string, unknown>[] };
  doc.nodes = [{ type: "paragraph", id: "10000000-0000-4000-8000-000000000001", children: [{ type: "text", text: first, marks: [] }] }];
  return Buffer.from(canonicalizeJcs(doc)).toString("base64");
};
const hashOf = (document: string) => createHash("sha256").update(Buffer.from(document, "base64")).digest("hex");
const textOf = (body: Record<string, unknown>) => Buffer.from(String(body.document), "base64").toString("utf8");


type Commit = { baseRevision: number; clientTransactionId: string; document: string; segments: string[]; stepsNotReceived?: true };
/** `refusing`: commits are refused for good, `refused` counts them; `hang`: openings wait. */
type Server = { attach: (page: Page) => Promise<void>; refusing: boolean; refused: number; hang: boolean; waiting: number; revision: number; document: string; head: Record<string, unknown>; commits: Commit[]; submitted: number[] };

async function serve(page: Page): Promise<Server> {
  const state: Server = { attach, refusing: true, refused: 0, hang: false, waiting: 0, revision: 0, document: version(START), head: {}, commits: [], submitted: [] };
  const fake = generatedServer("puno");
  async function attach(tab: Page) {
    await tab.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await tab.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const response = () => fake.answer("student", request.method(), path, request.postData());
      if (path.startsWith("/api/v1/evidence/commit")) {
        const sent = request.postDataJSON() as Commit;
        if (state.refusing) state.refused += 1;
        if (state.refusing) return route.fulfill({ status: 422, json: { status: "invalid" } });
        state.commits.push(sent);
        const answer = response();
        if (answer === "hang") return;
        const events = (JSON.parse(Buffer.from(sent.segments[0]!, "base64").toString("utf8")) as { events: { sequence: number }[] }).events;
        Object.assign(state, { revision: sent.baseRevision + 1, document: sent.document,
          head: { headSegmentHash: sent.clientTransactionId.replace(/^seg-/u, ""), lastSequenceTo: events.at(-1)!.sequence } });
        return route.fulfill(answer);
      }
      if (request.method() === "GET" && /\/declaration-v\d$/u.test(path)) {
        return route.fulfill({ json: { submitted: false, currentRevision: state.revision, version: 0, formText: null, currentForm: null, declarationSha256: null, uploads: [], state: "none", draft: null, payload: null } });
      }
      if (request.method() === "POST" && /submission/u.test(path)) state.submitted.push((request.postDataJSON() as { revision: number }).revision);
      const answer = response();
      if (answer === "hang") return;
      if (path !== "/api/v1/evidence/open") return route.fulfill(answer);
      if (state.hang) { state.waiting += 1; return; }
      const result = JSON.parse(answer.body ?? "{}");
      delete result.schemaVersion;
      state.revision ||= result.currentRevision;
      return route.fulfill({ json: { ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        document: state.document, documentHash: hashOf(state.document), currentRevision: state.revision, ...state.head } });
    });
  }
  await attach(page);
  return state;
}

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
  // Letters keep coming until the choice is answered, so the last one is always younger than the sheet's pause.
  await editorOf(page).evaluate((el) => {
    const { commands } = (el as unknown as { editor: { commands: { insertContent: (text: string) => boolean } } }).editor;
    commands.insertContent(" kraj");
    const typing = setInterval(() => {
      if (document.querySelector('dialog[open] [role="alert"]') === null) commands.insertContent("a");
      else clearInterval(typing);
    }, 50);
  });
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
  expect(textOf(server.commits[0]!)).toContain(`${MINE} kraj`);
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
