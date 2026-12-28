// OPORAVAK-SLANJA: the student chooses between the text of this device and the server's version. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const START = "Zajednički početak";
const MINE = "Zaključak donosi usporedbu triju oglednih gradova";
const NEWER = "Novija rečenica s drugog uređaja";
const KEEP = "Zadrži moj tekst";
const TAKE = "Uzmi verziju s poslužitelja";

const version = (first: string) => {
  const doc = structuredClone(FIXTURE_V4) as { nodes: Record<string, unknown>[] };
  doc.nodes = [{ type: "paragraph", id: "10000000-0000-4000-8000-000000000001", children: [{ type: "text", text: first, marks: [] }] }];
  return Buffer.from(canonicalizeJcs(doc)).toString("base64");
};
const hashOf = (document: string) => createHash("sha256").update(Buffer.from(document, "base64")).digest("hex");
const textOf = (body: Record<string, unknown>) => Buffer.from(String(body.document), "base64").toString("utf8");

/** `refusing`: the answer to every commit; `hang`: opens wait; `moved`: another device saved a version. */
type Server = { refusing: boolean; hang: boolean; waiting: number; moved: boolean; base: number; commits: Record<string, unknown>[] };

async function serve(page: Page): Promise<Server> {
  const state: Server = { refusing: true, hang: false, waiting: 0, moved: false, base: 0, commits: [] };
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      state.commits.push(request.postDataJSON() as Record<string, unknown>);
      if (state.refusing) return route.fulfill({ status: 422, json: { status: "invalid" } });
      return; // The receipt of the new version is not part of this test.
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    if (state.hang) { state.waiting += 1; return; }
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    state.base = result.currentRevision;
    const document = version(state.moved ? NEWER : START);
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, document, documentHash: hashOf(document),
      ...(state.moved ? { currentRevision: result.currentRevision + 1, headSegmentHash: "b".repeat(64), lastSequenceTo: result.lastSequenceTo + 1 } : {}),
    } });
  });
  return state;
}

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const dialogOf = (page: Page) => page.getByRole("dialog", { name: "Poslužitelj ne preuzima promjene s ovog uređaja" });
const choiceOf = (page: Page, name: string) => dialogOf(page).getByRole("button", { name });
const openChoice = (page: Page) => page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });

async function toChoice(page: Page) {
  await page.goto(`/aplikacija${work.path}`);
  await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editorOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(`. ${MINE}`);
  await openChoice(page);
  await expect(choiceOf(page, KEEP)).toBeEnabled({ timeout: 20_000 });
}

/** The journal says the recorder stopped, as after a change it does not support. */
const stopRecorder = (page: Page) => page.evaluate(async () => {
  const done = <T,>(request: IDBRequest<T>) => new Promise<T>((yes, no) => { request.onsuccess = () => yes(request.result); request.onerror = () => no(request.error); });
  let marked = 0;
  for (const { name } of await indexedDB.databases()) {
    const db = await done(indexedDB.open(name!));
    if (db.objectStoreNames.contains("meta") && db.objectStoreNames.contains("salvage")) {
      const store = db.transaction("meta", "readwrite").objectStore("meta");
      for (const meta of await done(store.getAll())) { await done(store.put({ ...meta, evidenceStopped: "unsupported_step" })); marked += 1; }
    }
    db.close();
  }
  return marked;
});

test("„Zadrži moj tekst”: one new version with the note, over the version that was shown", async ({ page }) => {
  const server = await serve(page);
  await toChoice(page);
  await expect(dialogOf(page).locator("ins").last()).toContainText(MINE);
  await expect(dialogOf(page).locator("del")).toHaveCount(0);
  const before = server.commits.length;
  server.refusing = false;
  await choiceOf(page, KEEP).dblclick();
  await expect(dialogOf(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(before + 1);
  const sent = server.commits.at(-1)!;
  expect(sent).toMatchObject({ baseRevision: server.base, stepsNotReceived: true });
  expect(textOf(sent)).toContain(MINE);
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toHaveCount(0);
});

test("„Uzmi verziju s poslužitelja”: the work goes on from it and nothing of this device is sent", async ({ page }) => {
  const server = await serve(page);
  await toChoice(page);
  const before = server.commits.length;
  server.refusing = false;
  await choiceOf(page, TAKE).press("Enter");
  await expect(dialogOf(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(editorOf(page)).toContainText(START, { timeout: 20_000 });
  await expect(editorOf(page)).not.toContainText(MINE);
  expect(server.commits).toHaveLength(before);
  await editorOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" i nastavak");
  await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(before + 1);
  expect(server.commits.at(-1)).not.toHaveProperty("stepsNotReceived");
});

test("closed without a choice: the text stays, and the choice is there after the page is opened again", async ({ page }) => {
  await serve(page);
  await toChoice(page);
  await page.keyboard.press("Escape");
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(editorOf(page)).toContainText(MINE);
  await page.reload();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await openChoice(page);
  await expect(choiceOf(page, KEEP)).toBeEnabled({ timeout: 20_000 });
  await expect(dialogOf(page).locator("ins").last()).toContainText(MINE);
});

test("the page is closed in the middle of the choice: the text and the choice are not lost, one version is sent", async ({ page }) => {
  const server = await serve(page);
  await toChoice(page);
  const before = server.commits.length;
  // Before the take: the server does not answer the choice.
  server.hang = true;
  await choiceOf(page, KEEP).click();
  await expect.poll(() => server.waiting).toBe(1);
  server.hang = false;
  await page.reload();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await openChoice(page);
  await expect(choiceOf(page, KEEP)).toBeEnabled({ timeout: 20_000 });
  // After the take: the load that follows it does not finish.
  const resent = server.commits.length;
  expect(resent).toBeGreaterThanOrEqual(before);
  server.refusing = false;
  let opens = 0;
  await page.route("**/api/v1/evidence/open", (route) => ((opens += 1) > 1 ? undefined : route.fallback()));
  await choiceOf(page, KEEP).click();
  await expect.poll(() => opens, { timeout: 20_000 }).toBe(2);
  await page.unroute("**/api/v1/evidence/open");
  await page.reload();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(resent + 1);
  expect(server.commits.at(-1)).toMatchObject({ stepsNotReceived: true });
});

test("a version that came after the one shown is not replaced: the student sees it and decides again", async ({ page }) => {
  const server = await serve(page);
  await toChoice(page);
  const before = server.commits.length;
  server.moved = true;
  await choiceOf(page, KEEP).click();
  await expect(dialogOf(page).getByRole("alert")).toContainText("Odluka nije primijenjena");
  await expect(dialogOf(page).locator("del").filter({ hasText: "Novija" })).toHaveCount(1);
  await expect(choiceOf(page, KEEP)).toBeFocused();
  expect(server.commits).toHaveLength(before);
  server.refusing = false;
  await choiceOf(page, KEEP).click();
  await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(before + 1);
  expect(server.commits.at(-1)).toMatchObject({ baseRevision: server.base + 1, stepsNotReceived: true });
});

test("the same choice once the recording on the device has stopped", async ({ page }) => {
  const server = await serve(page);
  await toChoice(page);
  await page.keyboard.press("Escape");
  expect(await stopRecorder(page)).toBeGreaterThan(0);
  await page.reload();
  await openChoice(page);
  await expect(choiceOf(page, KEEP)).toBeEnabled({ timeout: 20_000 });
  const before = server.commits.length;
  server.refusing = false;
  await choiceOf(page, KEEP).click();
  await expect(editorOf(page)).toContainText(MINE, { timeout: 20_000 });
  await expect.poll(() => server.commits.length, { timeout: 20_000 }).toBe(before + 1);
  expect(server.commits.at(-1)).toMatchObject({ stepsNotReceived: true });
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toHaveCount(0);
});

for (const width of [390, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`the choice fits and passes axe (${width}, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await serve(page);
      await toChoice(page);
      await setTheme(page, theme);
      await choiceOf(page, TAKE).scrollIntoViewIfNeeded();
      await axe(page, test.info(), `izbor-teksta-uredaja-${width}-${theme}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/a-${width}-${theme}.png`, animations: "disabled" });
    });
  }
}
