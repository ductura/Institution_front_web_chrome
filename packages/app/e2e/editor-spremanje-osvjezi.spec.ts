import { installJournalFixture } from "./fixtures/journal";
// ED-CIJELI: what the student types reaches the server and comes back after a reload. The invented server keeps the
// document of the last evidence/commit (the exact JCS bytes the editor sends) and answers the next evidence/open with
// it; the reload is a fresh browser context, so nothing comes from the device's own journal. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { WORKER_LOADER_CSP, WORKER_LOADER_SOURCE } from "../next.config";
import { BASE_PATH } from "../src/bases";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page, type Worker } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { pressTool } from "./fixtures/bar-tool";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const TYPED = "Sintetična rečenica koja mora preživjeti osvježavanje";

/** The invented server: evidence/open answers the stored document; every commit stores its document and waits. */
async function serve(page: Page, stored: { document: string }, commits: string[]) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      const body = JSON.parse(request.postData() ?? "{}") as { document?: string };
      if (typeof body.document === "string") commits.push(body.document);
      return;
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    const bytes = Buffer.from(stored.document, "base64");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: stored.document,
    } });
  });
}

async function open(page: Page) {
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

test("typed text is sent to the server and is there after a reload in a fresh browser", async ({ page, browser, baseURL }) => {
  const stored = { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") };
  const commits: string[] = [];
  await serve(page, stored, commits);
  const editor = await open(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${TYPED}`);
  await expect.poll(() => commits.some((d) => Buffer.from(d, "base64").toString("utf8").includes(TYPED)), { timeout: 30_000 }).toBe(true);

  // The server now holds the last document sent; a new browser (no local journal) reads only what the server gives.
  stored.document = [...commits].reverse().find((d) => Buffer.from(d, "base64").toString("utf8").includes(TYPED))!;
  const fresh = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await installJournalFixture(fresh);
  const again = await fresh.newPage();
  await serve(again, stored, []);
  const reopened = await open(again);
  await expect(reopened).toContainText(TYPED);
  await fresh.close();
});

// The slash's /provjera puts the "to be checked" mark into the text, and the mark is part of the evidence like any text.
test("the mark from /provjera is sent to the server and is there after a reload in a fresh browser", async ({ page, browser, baseURL }) => {
  const stored = { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") };
  const commits: string[] = [];
  await serve(page, stored, commits);
  const editor = await open(page);
  await expect(editor).not.toContainText("[?]");
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  // The browser reports a moved caret a moment after the key; an Enter before that splits the paragraph at the old place.
  await expect.poll(() => editor.evaluate((el) => {
    const { anchorNode, anchorOffset } = getSelection()!;
    const rest = document.createRange();
    rest.selectNodeContents(el.querySelector("p")!);
    rest.setStart(anchorNode!, anchorOffset);
    return rest.toString();
  })).toBe("");
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press("Enter");
  await page.keyboard.type("/provjera");
  await expect(page.getByRole("dialog", { name: "Naredbe" }).getByRole("option", { selected: true })).toContainText("/provjera");
  await page.keyboard.press("Enter");
  await page.keyboard.type(TYPED);
  const line = `[?] ${TYPED}`;
  await expect(editor.locator("p", { hasText: line })).toHaveCount(1);
  await expect(editor).not.toContainText("/provjera");
  const holds = (document: string) => Buffer.from(document, "base64").toString("utf8").includes(line);
  await expect.poll(() => commits.some(holds), { timeout: 30_000 }).toBe(true);

  stored.document = [...commits].reverse().find(holds)!;
  const fresh = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  await installJournalFixture(fresh);
  const again = await fresh.newPage();
  await serve(again, stored, []);
  await expect((await open(again)).locator("p", { hasText: line })).toHaveCount(1);
  await fresh.close();
});

// PERF-8: the save's hashing really runs in the evidence worker of `next start`, under the loader's own CSP. If the
// build renamed the loader (the CSP route would miss it) or the worker failed, the page would fall back to its own
// thread without a word; here the worker must load with WORKER_LOADER_CSP, answer the save and still be alive.
test("the save is computed in the evidence worker under the loader's CSP", async ({ page }) => {
  // Header sources are relative to basePath; the browser asks for the loader under it.
  const loader = new RegExp(`^${BASE_PATH}${WORKER_LOADER_SOURCE.replace(":file", "[^/?#]+")}(?:[?#]|$)`);
  const refused: string[] = [];
  // Only the worker's own refusals; the page's are its CSP's business, not this test's.
  page.on("console", (message) => {
    if (message.worker() && /Content Security Policy/i.test(message.text())) refused.push(message.text());
  });
  const policies = new Map<string, string | undefined>();
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (loader.test(path)) policies.set(path, response.headers()["content-security-policy"]);
  });
  // PERF-12: the Upute checks worker loads through the same loader, so each worker is told apart by its answers:
  // the evidence worker answers `{ id, ok }`, the checks worker `{ id, findings }` or `{ id, failed }`.
  const workers: Worker[] = [];
  const ended: Worker[] = [];
  page.on("worker", (worker) => {
    if (!loader.test(new URL(worker.url()).pathname)) return;
    workers.push(worker);
    worker.on("close", () => ended.push(worker));
    // Counts each kind of answer in the worker's own global; the page's code is untouched.
    void worker.evaluate(() => {
      const scope = self as unknown as { answers: { evidence: number; checks: number }; postMessage: (message: unknown) => void };
      const post = scope.postMessage.bind(scope);
      scope.answers = { evidence: 0, checks: 0 };
      scope.postMessage = (message) => {
        const keys = typeof message === "object" && message !== null ? Object.keys(message) : [];
        if (keys.includes("ok")) scope.answers.evidence += 1;
        else if (keys.includes("findings") || keys.includes("failed")) scope.answers.checks += 1;
        post(message);
      };
    }).catch(() => undefined);
  });
  type Answers = { evidence: number; checks: number };
  const answersOf = (worker: Worker) =>
    worker.evaluate(() => (self as unknown as { answers?: { evidence: number; checks: number } }).answers ?? { evidence: 0, checks: 0 });
  const evidenceWorkers = async () => {
    const all = await Promise.all(workers.map(async (worker) => ({ worker, answers: await answersOf(worker) })));
    return all.filter(({ answers }) => answers.evidence > 0);
  };
  const commits: string[] = [];
  await serve(page, { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") }, commits);
  const editor = await open(page);
  const saved = (text: string) => () => commits.some((d) => Buffer.from(d, "base64").toString("utf8").includes(text));
  // The worker starts with the first save's first call.
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${TYPED}`);
  await expect.poll(saved(TYPED), { timeout: 30_000 }).toBe(true);
  // Exactly one worker computes the save.
  await expect.poll(async () => (await evidenceWorkers()).length, { timeout: 20_000 }).toBe(1);
  const [{ worker }] = (await evidenceWorkers()) as [{ worker: Worker; answers: Answers }];
  // From here on, count only the next save's answers.
  await worker.evaluate(() => { (self as unknown as { answers: { evidence: number } }).answers.evidence = 0; });

  // The next save is computed by the same worker; its commit waits behind the first, which the server never answers.
  await page.keyboard.type(" Druga sintetična rečenica");
  await expect.poll(async () => (await answersOf(worker)).evidence, { timeout: 20_000 }).toBeGreaterThan(0);
  // No other worker ever computed a save, and no loader worker answers both ways.
  const all = await Promise.all(workers.map(answersOf));
  expect(all.filter((answers) => answers.evidence > 0)).toHaveLength(1);
  expect(all.filter((answers) => answers.evidence > 0 && answers.checks > 0)).toEqual([]);
  // At most the evidence worker, the Upute checks worker and the faculty rules' own checks worker (ED-POB-20).
  expect(workers.length).toBeLessThanOrEqual(3);

  expect(policies.size).toBeGreaterThan(0);
  expect(new Set(policies.values())).toEqual(new Set([WORKER_LOADER_CSP]));
  expect(ended).toEqual([]);
  expect(page.workers()).toContain(worker);
  expect(refused).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`Lekta saves the cover and adds a citation after selected text at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const sentence = "Vrt je procvao.";
    const draft = { schemaVersion: 4, sources: [], nodes: [
      { type: "paragraph", id: manuscript.nodes[1]!.id, children: [{ type: "text", text: sentence, marks: [] }] },
    ] };
    const commits: string[] = [];
    await serve(page, { document: Buffer.from(canonicalizeJcs(draft)).toString("base64") }, commits);
    const editor = await open(page);
    const url = page.url();
    const lekta = page.getByRole("dialog", { name: "Lekta", exact: true });
    const show = async () => {
      if (width === 390) {
        await page.locator('[data-student-tools] [data-toolbar-action="more"]').click();
        await pressTool(page, page.getByRole("listbox", { name: "Svi alati" }).getByRole("option", { name: "Lekta", exact: true }).first());
      } else {
        await page.locator('[data-status-act="lekta"]').click();
      }
      await expect(lekta).toBeVisible();
    };

    await show();
    await page.screenshot({ path: info.outputPath(`lekta-${width}.jpg`), quality: 90, animations: "disabled", caret: "hide" });
    await lekta.locator('[data-lekta="cover"]').click();
    const cover = page.getByRole("dialog", { name: "Naslovnica" });
    await expect(cover.getByLabel("Mjesto")).toHaveValue("");
    await cover.getByLabel("Mjesto").fill("Sintetični Grad");
    await cover.getByRole("button", { name: "Spremi", exact: true }).click();
    await expect(lekta).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-work-place]")).toContainText("Sintetični Grad");
    await expect(editor).toBeFocused();
    await expect(editor).toHaveCSS("outline-style", "none");
    await expect(editor).toHaveCSS("box-shadow", "none");
    await page.screenshot({ path: info.outputPath(`cover-${width}.jpg`), quality: 90, animations: "disabled", caret: "hide" });
    await expect.poll(() => commits.some((d) =>
      JSON.parse(Buffer.from(d, "base64").toString("utf8")).cover?.place === "Sintetični Grad"), { timeout: 30_000 }).toBe(true);

    const paragraph = editor.locator("p").first();
    await paragraph.click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(sentence);
    await show();
    await lekta.locator('[data-lekta="sources"]').click();
    await lekta.locator('[data-lekta="newSource"]').click();
    const form = page.getByRole("dialog", { name: "Novi izvor" });
    await form.getByLabel("Prezime").fill("Horvat");
    await form.getByLabel("Ime", { exact: true }).fill("Ivana");
    await form.getByLabel("Godina izdanja").fill("2024");
    await form.getByLabel("Naslov", { exact: true }).fill("Ogledna knjiga o vrtovima");
    await form.getByLabel("Mjesto izdanja").fill("Sintetični Grad");
    await form.getByLabel("Nakladnik").fill("Sintetični nakladnik");
    await page.screenshot({ path: info.outputPath(`source-${width}.jpg`), quality: 90, animations: "disabled", caret: "hide" });
    await form.getByRole("button", { name: "Dodaj i citiraj" }).click();
    await expect(paragraph.locator("[data-citation]")).toHaveCount(1);
    // The chip paints its author and year via CSS. The text node before it must keep the selection and a space.
    expect(await paragraph.locator("[data-citation]").evaluate((node) => node.previousSibling?.textContent)).toBe(sentence + " ");
    await expect(page.locator("#bib")).toContainText("Ogledna knjiga o vrtovima");
    await expect(editor).toBeFocused();
    await expect(editor).toHaveCSS("outline-style", "none");
    await expect(editor).toHaveCSS("box-shadow", "none");
    await page.screenshot({ path: info.outputPath(`cited-${width}.jpg`), quality: 90, animations: "disabled", caret: "hide" });
    await expect(page).toHaveURL(url);
  });
}
