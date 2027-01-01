import { axe } from "./a11y/check";
import { installJournalFixture } from "./fixtures/journal";
// ED-E2E-OTPORNOST: the real v4 editor (the host's work page, not the development /#/doc/ one) in the ordinary CI run:
// the network drops in the middle of typing, the sign-in ends, two tabs hold the same work, the page is reloaded.
// Nothing the student typed is lost. The invented server keeps the document of the last evidence/commit it accepted
// (the exact JCS bytes the editor sends) and answers the next evidence/open with it; `behaviour` says how the next
// commits are answered. Every person, text and value is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { localCopies } from "./fixtures/local-copies";
import { skipGuide } from "./fixtures/guide";
import { barItem, pressBarItem } from "./fixtures/table-bar";
import type { BrowserContext } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { me } from "./fixtures/me";
import { messagesHr as hr } from "../../../src/lib/i18n/messages.hr";
import { openAccountMenu } from "./rail-izbornik";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}

/** How the invented server answers a commit: it signs a receipt and keeps the document, or the sign-in has ended (401). */
type Behaviour = "accept" | "signed-out";
type LostReply = { sentence: string; id?: string; retried: boolean };
type Server = { lostReply?: LostReply; stored: { document: string }; commits: string[]; behaviour: Behaviour; displayName?: string | null; sessionTag?: string; journalScope?: string; session?: { ended: boolean; tag: string } };

const newServer = (): Server => ({
  stored: { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") },
  commits: [],
  behaviour: "accept",
});
const textOf = (document: string) => Buffer.from(document, "base64").toString("utf8");
/** Whether some commit the server received carries every one of the given sentences. */
const received = (server: Server, ...sentences: string[]) => () =>
  server.commits.some((d) => sentences.every((s) => textOf(d).includes(s)));

// A key pair made for this run only: the opened work names its public half as the receipt key, so the invented server
// signs real receipts. No key is kept in the repo.
const { privateKey: SIGNING_KEY, publicKey } = generateKeyPairSync("ed25519");
const KEY_ID = "izmisljeni-kljuc-potvrde-zv-1";
const PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const SCHEMA = "ductus-evidence-receipt-v2";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const DOMAIN = "d21fe0a3-103c-42e5-a29e-c102f9030af5";

/** Flat payload with sorted keys: its JCS text (strings, integers and nulls only). */
const jcs = (value: Record<string, unknown>) =>
  `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${JSON.stringify(value[key])}`).join(",")}}`;

function signedReceipt(payload: Record<string, unknown>) {
  const digest = createHash("sha256").update(jcs(payload), "utf8").digest();
  const input = Buffer.concat([Buffer.from(`${SCHEMA}\n`, "utf8"), digest]);
  return {
    payload,
    payloadDigestSha256: digest.toString("hex"),
    signature: {
      algorithm: "Ed25519", keyId: KEY_ID, keyVersion: "1", signatureEncoding: "raw",
      signatureBase64Url: nodeSign(null, input, SIGNING_KEY).toString("base64url"),
    },
  };
}

async function serve(page: Page, server: Server) {
  const fake = generatedServer("puno");
  const answered = new Map<string, { receipt: ReturnType<typeof signedReceipt>; revision: number }>();
  let head: { hash: string; receiptId: string } | null = null;
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (server.session?.ended && path !== "/api/v1/auth/login" && path !== LOGIN_DONE) return route.fulfill({ status: 401, json: { status: "unauthenticated" } });
    if (path === "/api/v1/evidence/commit") {
      if (server.behaviour === "signed-out") return route.fulfill({ status: 401, json: { status: "unauthenticated" } });
      const body = request.postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[]; document?: string };
      const known = answered.get(body.clientTransactionId);
      const loss = server.lostReply;
      if (known && loss && loss.id === body.clientTransactionId) loss.retried = true;
      if (known) return route.fulfill({ json: { status: "duplicate", duplicate: true, revision: known.revision, receipt: { status: "signed", signedReceipt: known.receipt } } });
      if (typeof body.document === "string") { server.commits.push(body.document); server.stored.document = body.document; }
      const bytes = Buffer.from(body.segments[0]!, "base64");
      const segment = JSON.parse(bytes.toString("utf8")) as { evidenceSchema: string; events: { sequence: number }[] };
      const hash = body.clientTransactionId.replace(/^seg-/u, "");
      const revision = body.baseRevision + 1;
      const receiptId = `potvrda-izmisljena-${revision}`;
      const receipt = signedReceipt({
        receiptSchema: SCHEMA, receiptId, evidencePackageId: "paket-izmisljeni-zv-1",
        documentId: body.documentId, sessionId: "sesija-izmisljena-zv-1", segmentId: `odsjecak-${revision}`, segmentHash: hash,
        predecessorSegmentHash: head?.hash ?? null, previousReceiptId: head?.receiptId ?? null,
        evidenceSchema: segment.evidenceSchema, evidenceProfileId: "standard-v1",
        sequenceFrom: segment.events[0]!.sequence, sequenceTo: segment.events[segment.events.length - 1]!.sequence,
        eventCount: segment.events.length, payloadBytes: bytes.byteLength, acceptedAt: "2026-11-15T10:00:00.000Z", revision,
        clientTransactionId: body.clientTransactionId, evidenceDomainId: DOMAIN, principalId: "72cd1705-85fc-4754-a382-c2500d038368",
      });
      head = { hash, receiptId };
      answered.set(body.clientTransactionId, { receipt, revision });
      // Persist the signed result first. Only the response is lost.
      if (loss && !loss.id && body.document && textOf(body.document).includes(loss.sentence)) {
        loss.id = body.clientTransactionId;
        return page.context().setOffline(true).then(() => route.abort("connectionreset"));
      }
      return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
    }
    // The same sign-in across reloads of one browser, so the device's journal is the one the page opened before.
    if (path === "/api/v1/me") return route.fulfill({ json: me({ roles: ["student"], displayName: server.displayName, institution: { displayName: "Ogledni fakultet" }, journalScope: server.journalScope ?? SCOPE, sessionTag: server.session?.tag ?? server.sessionTag ?? TAG }) });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    // FAK-20: the title page names the same account as the session.
    if (path.endsWith("/title-page") && server.displayName !== undefined) {
      const answer = JSON.parse(response.body ?? "{}");
      return route.fulfill({ json: { ...answer, titlePageValues: { ...answer.titlePageValues, author: server.displayName } } });
    }
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    result.receiptKeys = (result.receiptKeys as Record<string, unknown>[]).map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY }));
    const bytes = Buffer.from(server.stored.document, "base64");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: server.stored.document,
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

async function typeAtEnd(page: Page, text: string) {
  await page.locator('.ProseMirror[contenteditable="true"] p').first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${text}`);
}

const bar = (page: Page) => page.locator('footer[aria-label="Stanje rada"]');
const chip = (page: Page) => bar(page).locator("[data-tone]").first();

/** A new browser (no local journal): reads only what the server holds. */
async function freshBrowser(context: BrowserContext, server: Server) {
  const browser = context.browser()!;
  const fresh = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1440, height: 900 } });
  await installJournalFixture(fresh);
  const page = await fresh.newPage();
  await serve(page, server);
  return { fresh, page };
}

test.use({ viewport: { width: 1440, height: 900 } });
test.setTimeout(120_000);

for (const width of [390, 1440]) {
  test(`lost receipt at ${width}px: retry the accepted transaction and reopen one copy`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const server = newServer();
    const sentence = "Ogledni zapis bez prve potvrde";
    const loss: LostReply = { sentence, retried: false };
    server.lostReply = loss;
    await serve(page, server);
    const editor = await open(page);
    await typeAtEnd(page, sentence);
    await expect.poll(() => loss.id, { timeout: 30_000 }).toBeTruthy();
    // The local snapshot, not the unanswered request, supports this message.
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
    await expect(chip(page)).toHaveText(/^Izvan mreže, spremljeno na uređaju, čeka vezu: 1 izmjena$/, { timeout: 15_000 });
    expect(await page.evaluate(localCopies, sentence)).toBe(1);
    await expect(chip(page)).not.toContainText("Spremljeno na poslužitelju");
    if (width === 390) {
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(editor).toContainText(sentence);
      await page.setViewportSize({ width, height: 844 });
    }
    await context.setOffline(false);
    await expect.poll(() => loss.retried, { timeout: 30_000 }).toBe(true);
    await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
    expect(server.commits.filter((doc) => textOf(doc).includes(sentence))).toHaveLength(1);
    expect((await editor.innerText()).split(sentence)).toHaveLength(2);
    const { fresh, page: again } = await freshBrowser(context, server);
    try {
      const reopened = await open(again);
      await expect(reopened).toContainText(sentence);
      expect((await reopened.innerText()).split(sentence)).toHaveLength(2);
    } finally {
      await fresh.close();
    }
  });
}

// E04: the first paragraph has reached the server, but its receipt never reached the editor.
// Two more paragraphs are written while offline. Retrying must preserve all three boundaries.
for (const width of [1440, 390]) test(`E04: paragraphs typed after a lost receipt survive reconnecting in order, exactly once at ${width}px`, async ({ page, context }, info) => {
  await page.setViewportSize({ width, height: 844 });
  const first = "Prva bilješka o čitaonici.";
  const second = "Druga bilješka o posudbi.";
  const third = "Treća bilješka o katalogu.";
  const server = newServer();
  const loss: LostReply = { sentence: first, retried: false };
  server.lostReply = loss;
  await serve(page, server);
  const editor = await open(page);
  // End stops at the visual line break on a phone. Start after the entire
  // paragraph, including the inline formula, at either width.
  const paragraph = editor.locator("p").first();
  await paragraph.click();
  await paragraph.evaluate(node => window.getSelection()!.collapse(node, node.childNodes.length));
  await page.keyboard.press("Enter");
  await page.keyboard.insertText(first);
  await expect.poll(() => loss.id, { timeout: 30_000 }).toBeTruthy();
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);

  for (const paragraph of [second, third]) {
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(paragraph);
  }
  await expect.poll(() => page.evaluate(localCopies, third), { timeout: 15_000 }).toBe(1);
  await expect(chip(page)).not.toContainText("Spremljeno na poslužitelju");
  expect(textOf(server.stored.document)).not.toContain(second);
  expect(textOf(server.stored.document)).not.toContain(third);
  if (width === 390) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await axe(page, info, "editor-offline-390", { singleDocument: true });
  }

  await context.setOffline(false);
  await expect.poll(() => loss.retried, { timeout: 30_000 }).toBe(true);
  await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 30_000 });
  const { fresh, page: again } = await freshBrowser(context, server);
  try {
    const reopened = await open(again);
    for (const view of [editor, reopened]) {
      await expect(view.locator("p").filter({ hasText: /bilješka o (čitaonici|posudbi|katalogu)/ }))
        .toHaveText([first, second, third]);
    }
  } finally {
    await fresh.close();
  }
});

test("430px: undo an accepted edit with a lost reply and keep the replacement after reopening", async ({ page, context }) => {
  await page.setViewportSize({ width: 430, height: 844 });
  const undone = "IzmisljenaRijecZaPonistavanje";
  const replacement = "IzmisljenaZamjenskaRijec";
  const server = newServer();
  const loss: LostReply = { sentence: undone, retried: false };
  server.lostReply = loss;
  await serve(page, server);
  const editor = await open(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(` ${undone}`);
  await expect.poll(() => loss.id, { timeout: 30_000 }).toBeTruthy();
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await expect(chip(page)).toHaveText(/^Izvan mreže, spremljeno na uređaju, čeka vezu: 1 izmjena$/, { timeout: 15_000 });
  expect(textOf(server.stored.document)).toContain(undone);

  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(editor).not.toContainText(undone);
  await page.keyboard.insertText(` ${replacement}`);
  await expect(editor).toContainText(replacement);
  await expect.poll(() => page.evaluate(localCopies, replacement), { timeout: 15_000 }).toBe(1);
  await expect(chip(page)).not.toContainText("Spremljeno na poslužitelju");

  await context.setOffline(false);
  await expect.poll(() => loss.retried, { timeout: 30_000 }).toBe(true);
  await expect.poll(() => {
    const final = textOf(server.stored.document);
    return { replacementCount: final.split(replacement).length - 1, undone: final.includes(undone) };
  }, { timeout: 30_000 }).toEqual({ replacementCount: 1, undone: false });
  await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
  expect(server.commits.filter(doc => textOf(doc).includes(undone))).toHaveLength(1);
  const { fresh, page: again } = await freshBrowser(context, server);
  try {
    const reopened = await open(again);
    await expect(reopened).toContainText(replacement);
    await expect(reopened).not.toContainText(undone);
    expect((await reopened.innerText()).split(replacement)).toHaveLength(2);
  } finally {
    await fresh.close();
  }
});

test("the byline follows the student profile without putting the name in the saved work", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "1"));
  const server = newServer();
  const author = "Iva Ogledna";
  const sentence = "Sintetična rečenica za provjeru potpisa rada.";
  server.displayName = author;
  await serve(page, server);
  const editor = await open(page);
  const sheet = page.locator("main > .sheet");
  // ED-PAPIR-WORD: on the A4 page the title page (Naslovnica) names the author; the masthead byline above the text
  // stays hidden there (StudentManuscript ".paper:not([data-paged]) .byline"), so the name shows exactly once.
  await expect(sheet.getByRole("region", { name: "Naslovnica" }).getByText(author, { exact: true })).toBeVisible();
  await expect(sheet.getByText(author, { exact: true }).filter({ visible: true })).toHaveCount(1);
  await expect(editor).not.toContainText(author);
  await typeAtEnd(page, sentence);
  await expect.poll(received(server, sentence), { timeout: 30_000 }).toBe(true);
  expect(server.commits.some((bytes) => textOf(bytes).includes(author))).toBe(false);

  // The account no longer supplies a display name. The text is still there after reopening.
  server.displayName = null;
  await page.reload();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(editor).toContainText(sentence, { timeout: 15_000 });
  await expect(sheet).not.toContainText(author);
  await expect(sheet).toContainText("Ogledni fakultet");
});

// ED-OGL-20-RUCNA-KOPIJA: Ctrl+S right after typing waits until the text is on the server, then names it "Ručna kopija"
// in the work's history (work.checkpoints.post), once; the browser's own "Save page" does not open.
test("Ctrl+S right after typing keeps 'Ručna kopija' once the text is on the server", async ({ page }) => {
  const server = newServer();
  await serve(page, server);
  const asked: unknown[] = [];
  await page.route("**/api/v1/works/*/checkpoints", (route) => {
    asked.push(route.request().postDataJSON());
    return route.fulfill({ json: { outcome: "saved", revision: 2 } });
  });
  await open(page);
  await typeAtEnd(page, "Sintetična rečenica prije ručne kopije.");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Kopija je spremljena na poslužitelju.")).toBeVisible({ timeout: 30_000 });
  expect(server.commits.some((d) => textOf(d).includes("Sintetična rečenica prije ručne kopije."))).toBe(true);
  expect(asked).toEqual([{ name: "Ručna kopija" }]);
});

test("the network drops in the middle of typing: nothing is lost and the whole text goes out when it returns", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  const editor = await open(page);
  const BEFORE = "Sintetična rečenica prije prekida veze";
  const DURING = "Sintetična rečenica tijekom prekida veze";
  const AFTER = "Sintetična rečenica nakon povratka veze";

  await typeAtEnd(page, BEFORE);
  await expect.poll(received(server, BEFORE), { timeout: 30_000 }).toBe(true);

  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže");
  await page.keyboard.type(` ${DURING}`);
  // The text is in the page and on the device, the chip never claims the server has it.
  await expect(editor).toContainText(DURING);
  await expect(chip(page)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  await expect(chip(page)).not.toContainText("poslužitelj");
  expect(server.commits.some((d) => textOf(d).includes(DURING))).toBe(false);

  await context.setOffline(false);
  await page.keyboard.type(` ${AFTER}`);
  await expect(editor).toContainText(`${BEFORE} ${DURING} ${AFTER}`);
  await expect.poll(received(server, BEFORE, DURING, AFTER), { timeout: 30_000 }).toBe(true);

  // A new browser reads the text from the server: all three sentences, once each.
  const { fresh, page: again } = await freshBrowser(context, server);
  const reopened = await open(again);
  await expect(reopened).toContainText(`${BEFORE} ${DURING} ${AFTER}`);
  for (const sentence of [BEFORE, DURING, AFTER]) expect((await reopened.innerText()).split(sentence)).toHaveLength(2);
  await fresh.close();
});

test("the sign-in ends while typing: the text stays on the page and on the device, and goes out after signing in again", async ({ page }) => {
  const server = newServer();
  await serve(page, server);
  const editor = await open(page);
  const FIRST = "Sintetična prva rečenica prije isteka prijave";
  const LATER = "Sintetična rečenica nakon isteka prijave";

  await typeAtEnd(page, FIRST);
  await expect.poll(received(server, FIRST), { timeout: 30_000 }).toBe(true);

  // From here the server says the session is gone (401) to every commit.
  server.behaviour = "signed-out";
  const sent = server.commits.length;
  await page.keyboard.type(` ${LATER}`);
  await expect(editor).toContainText(LATER);
  // The sending stops and says so; the text stays on the device, and the chip never claims the server has it.
  await expect(chip(page)).toContainText("Greška", { timeout: 20_000 });
  await expect(bar(page)).toContainText("Slanje je zaustavljeno. Tekst je na uređaju.");
  await expect(chip(page)).not.toContainText("Spremljeno na poslužitelju");
  expect(server.commits).toHaveLength(sent);

  // A reload while signed out: the device's journal still holds the text.
  await page.reload();
  const reopened = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(reopened).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(reopened).toContainText(LATER, { timeout: 15_000 });
  expect(server.commits).toHaveLength(sent);

  // The student signs in again: the waiting text goes out, whole.
  server.behaviour = "accept";
  await page.reload();
  const signedIn = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(signedIn).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(signedIn).toContainText(LATER, { timeout: 15_000 });
  await signedIn.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Sintetična završna rečenica.");
  await expect.poll(received(server, FIRST, LATER, "Sintetična završna rečenica."), { timeout: 30_000 }).toBe(true);
});

test("a reload while the server has not answered brings the text back from the device, and it is not doubled", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  const editor = await open(page);
  const SENTENCE = "Sintetična rečenica koja preživi ponovno učitavanje";

  // The server is unreachable for this page: the text is only on the device when the reload comes.
  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže");
  await typeAtEnd(page, SENTENCE);
  await expect(editor).toContainText(SENTENCE);
  await expect(chip(page)).toContainText(/spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  expect(server.commits.some((d) => textOf(d).includes(SENTENCE))).toBe(false);

  // Reconnecting can otherwise let the old page finish the commit during
  // navigation. Only the new page should receive a receipt in this scenario.
  let navigated = false;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) navigated = true;
  });
  await page.route("**/api/v1/evidence/commit", (route) => {
    if (navigated) return route.fallback();
    // An unanswered request from the old page is cancelled on reload.
  });
  await context.setOffline(false);
  await page.reload();
  const reopened = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(reopened).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(reopened).toContainText(SENTENCE, { timeout: 15_000 });
  // The waiting change goes out now, once.
  await expect.poll(received(server, SENTENCE), { timeout: 30_000 }).toBe(true);
  expect(server.commits.filter((d) => textOf(d).includes(SENTENCE))).toHaveLength(1);
  await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
  expect((await reopened.innerText()).split(SENTENCE)).toHaveLength(2);

  // A new browser reads it from the server, once.
  const { fresh, page: again } = await freshBrowser(context, server);
  const elsewhere = await open(again);
  await expect(elsewhere).toContainText(SENTENCE);
  expect((await elsewhere.innerText()).split(SENTENCE)).toHaveLength(2);
  await fresh.close();
});

// NATPIS-NA-LISTU: the words of a table's title are saved while they are written, before Enter or a click elsewhere.
test("a table's title still being written without the network survives a reload, once", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  const editor = await open(page);
  const added = " u izmisljenom vrtu";
  const caption = (sheet: typeof editor) => sheet.locator('[data-atom="table"] caption').first();
  await context.setOffline(true);
  await expect(chip(page)).toContainText("Izvan mreže");
  await caption(editor).click();
  const title = caption(editor).getByRole("textbox", { name: "Naslov tablice" });
  await page.keyboard.press("End");
  await page.keyboard.type(added);
  await expect(chip(page)).toContainText(/spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  await expect(title).toBeFocused();
  expect(received(server, added)()).toBe(false);

  // Only the new page may send the waiting change.
  let navigated = false;
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigated = true; });
  await page.route("**/api/v1/evidence/commit", (route) => (navigated ? route.fallback() : undefined));
  await context.setOffline(false);
  await page.reload();
  const reopened = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(reopened).toBeVisible({ timeout: 20_000 });
  await expect(caption(reopened)).toContainText(added, { timeout: 15_000 });
  await expect.poll(received(server, added), { timeout: 30_000 }).toBe(true);
  expect(textOf(server.stored.document).split(added)).toHaveLength(2);
});

test("two tabs of the same work: the second one only reads and sends nothing, the first keeps the text", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  const first = await open(page);
  const IN_FIRST = "Sintetična rečenica iz prve kartice";
  await typeAtEnd(page, IN_FIRST);
  await expect.poll(received(server, IN_FIRST), { timeout: 30_000 }).toBe(true);
  const sent = server.commits.length;

  // The second tab of the same browser holds the same work: it is read-only and says so, and saves nothing.
  const second = await context.newPage();
  await serve(second, server);
  await second.goto(`/aplikacija${work.path}`);
  await expect(second.locator("header[data-one-bar]").getByText("Otvoreno u drugoj kartici, samo čitanje")).toBeVisible({ timeout: 20_000 });
  await expect(second.getByText(/Ova kartica ništa ne sprema dok je druga otvorena/)).toBeVisible();
  await skipGuide(second);
  const other = second.locator('.ProseMirror').first();
  await expect(other).toHaveAttribute("contenteditable", "false");
  await expect(second.getByText(/Zadnje spremanje na poslužitelju:/)).toBeVisible();
  await other.click();
  await second.keyboard.type(" Sintetična rečenica koja se ne smije spremiti");
  await second.waitForTimeout(3_000);
  expect(server.commits).toHaveLength(sent);
  await expect(other).not.toContainText("koja se ne smije spremiti");

  // The first tab is untouched and keeps working; closing the second changes nothing in the text.
  const MORE = "Sintetična daljnja rečenica prve kartice";
  await first.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(` ${MORE}`);
  await expect.poll(received(server, IN_FIRST, MORE), { timeout: 30_000 }).toBe(true);
  await second.close();
  await page.reload();
  const again = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(again).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(again).toContainText(MORE, { timeout: 15_000 });
  for (const sentence of [IN_FIRST, MORE]) expect((await again.innerText()).split(sentence)).toHaveLength(2);
  expect(server.commits.some((d) => textOf(d).includes("koja se ne smije spremiti"))).toBe(false);
});

test.describe("Mobile recovery after a closed tab", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a local edit survives closing offline and receives a single confirmed copy after reconnecting", async ({ page, context }) => {
    const server = newServer();
    const marker = "Bilješka nakon prekida veze na mobitelu.";
    const copies = () => server.commits.filter(document => textOf(document).includes(marker));
    await serve(page, server);
    const editor = await open(page);
    await context.setOffline(true);
    await expect(chip(page)).toContainText("Izvan mreže");
    await editor.locator("p").first().tap();
    await expect(editor).toBeFocused();
    await page.keyboard.insertText(marker);
    await expect(editor).toContainText(marker);
    await expect(chip(page)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: [1-9]\d* izmjen/, { timeout: 15_000 });
    await expect(chip(page)).not.toContainText("poslužitelj");

    // Close before reconnecting so only the new tab can send the local edit.
    await page.close();
    expect(copies()).toHaveLength(0);
    expect(textOf(server.stored.document)).not.toContain(marker);
    await context.setOffline(false);
    const next = await context.newPage();
    await serve(next, server);
    const restored = await open(next);
    await expect(restored).toContainText(marker, { timeout: 15_000 });
    await expect.poll(received(server, marker), { timeout: 30_000 }).toBe(true);
    await expect(chip(next)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
    expect((await restored.innerText()).split(marker)).toHaveLength(2);

    // Check what a reader with no local journal actually receives.
    const { fresh, page: reader } = await freshBrowser(context, server);
    try {
      const confirmed = await open(reader);
      await expect(confirmed).toContainText(marker);
      expect((await confirmed.innerText()).split(marker)).toHaveLength(2);
      expect(copies()).toHaveLength(1);
    } finally {
      await fresh.close();
    }
  });
});

test.describe("Mobile handover to an already open tab", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the waiting tab takes the lock, recovers the offline edit and can save the next edit", async ({ page, context }) => {
    const server = newServer();
    const local = "Lokalna izmjena prve kartice.";
    const next = "Nastavak iz druge kartice.";
    await serve(page, server);
    const first = await open(page);
    const waiting = await context.newPage();
    await serve(waiting, server);
    await waiting.goto(`/aplikacija${work.path}`);
    await skipGuide(waiting);
    const notice = waiting.getByText(/Ova kartica ništa ne sprema dok je druga otvorena/);
    await expect(notice).toBeVisible({ timeout: 20_000 });
    await expect(waiting.locator(".ProseMirror").first()).toHaveAttribute("contenteditable", "false");
    await page.bringToFront();
    await context.setOffline(true);
    await expect(chip(page)).toContainText("Izvan mreže");
    await first.locator("p").first().tap();
    await expect(first).toBeFocused();
    await page.keyboard.insertText(local);
    await expect(chip(page)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka vezu: [1-9]\d* izmjen/, { timeout: 15_000 });
    expect(received(server, local)()).toBe(false);
    await page.close();
    await waiting.bringToFront();
    await context.setOffline(false);
    const editor = waiting.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await expect(notice).toBeHidden();
    await expect(editor).toContainText(local, { timeout: 15_000 });
    await expect(chip(waiting)).toContainText("Spremljeno na poslužitelju", { timeout: 30_000 });
    expect(server.commits.filter(doc => textOf(doc).includes(local))).toHaveLength(1);
    // The end of the last line: the middle of a two-line paragraph is the border of its lines, and End stops at the end of
    // the tapped line, so the next edit could land inside the first one.
    const paragraph = editor.locator("p").first();
    const box = (await paragraph.boundingBox())!;
    await paragraph.tap({ position: { x: box.width - 4, y: box.height - 8 } });
    await waiting.keyboard.press("End");
    await waiting.keyboard.insertText(next);
    await expect.poll(received(server, local, next), { timeout: 30_000 }).toBe(true);
    await expect(chip(waiting)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
    await waiting.reload();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    for (const phrase of [local, next]) {
      await expect(editor).toContainText(phrase);
      expect((await editor.innerText()).split(phrase)).toHaveLength(2);
      expect(textOf(server.stored.document).split(phrase)).toHaveLength(2);
    }
    expect(server.commits.filter(doc => textOf(doc).includes(next))).toHaveLength(1);
  });
});

// ED-POB-110: replacing typed text with a citation changes the work, so it must survive like typing does.
test("a pasted entry linked to typed text without the network survives a reload, once", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  await startWithEditorPanel(page);
  const editor = await open(page);
  const typed = "(Izmisljeni, 2022: 3-4)";
  const title = "Izmisljena ogledna knjiga";
  await typeAtEnd(page, `Vidi ${typed} u kontekstu`);
  await expect.poll(received(server, typed), { timeout: 30_000 }).toBe(true);
  await page.locator('[role="tab"][data-group="sources"]').click();
  await page.getByRole("button", { name: "Uvezi izvore", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
  await dialog.getByRole("button", { name: "Zalijepljeni popis literature" }).click();

  await context.setOffline(true);
  await dialog.getByRole("textbox").fill(`Izmisljeni, A. (2022). ${title}. Grad: Nakladnik.`);
  await dialog.getByRole("button", { name: "Provjeri popis" }).click();
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Uvezi označeno (1)" }).click();
  await dialog.getByRole("button", { name: "Pregledaj povezivanje" }).click();
  await dialog.getByRole("button", { name: "Zamijeni označeni tekst navodom" }).click();
  await expect(dialog).toContainText("Navod je povezan s izvorom.");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  const linked = (sheet: typeof editor) => sheet.locator("p").filter({ hasText: "u kontekstu" }).locator('[data-citation][data-locator="3-4"]');
  await expect(linked(editor)).toHaveCount(1);
  await expect(chip(page)).toContainText(/spremljeno na uređaju, čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  expect(received(server, title)()).toBe(false);

  // Only the new page may send the waiting change.
  let navigated = false;
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigated = true; });
  await page.route("**/api/v1/evidence/commit", (route) => (navigated ? route.fallback() : undefined));
  await context.setOffline(false);
  await page.reload();
  const reopened = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(reopened).toBeVisible({ timeout: 20_000 });
  await expect(linked(reopened)).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(received(server, title), { timeout: 30_000 }).toBe(true);
  await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
  const saved = textOf(server.stored.document);
  expect(saved.split(title)).toHaveLength(2);
  expect(saved).not.toContain(typed);
  expect(saved).toContain("u kontekstu");

  const { fresh, page: again } = await freshBrowser(context, server);
  try {
    await expect(linked(await open(again))).toHaveCount(1);
  } finally {
    await fresh.close();
  }
});

// ED-POB-88: a table sorted by a column and the sum under it, without the network, after Undo and after a reload.
for (const width of [1440, 390]) {
  test(`a sorted table and the sum written under a column stay after undo, a lost network and a reload at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    const rows = [["Grad", "Broj"], ["Zadar", "1.200,5"], ["Čakovec", "10"], ["Cres", "9,25"], ["Ukupno", ""]];
    const inOrder = [rows[0], rows[3], rows[2], rows[1], rows[4]], withSum = [...inOrder.slice(0, 4), ["Ukupno", "1.219,75"]];
    const server = newServer();
    server.stored.document = Buffer.from(canonicalizeJcs({ ...manuscript, nodes: manuscript.nodes.map((node) => {
      if (node.type !== "table") return node;
      const { merges: _merges, cellFills: _fills, ...rest } = node;
      return { ...rest, header: true, rows };
    }) })).toString("base64");
    await serve(page, server);
    const editor = await open(page);
    const table = editor.locator('[data-atom="table"]').first();
    const cells = () => table.locator("tr").evaluateAll((all) => all.map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent!.trim())));
    const cell = (row: number, column: number) => table.locator(`[data-row="${row}"][data-col="${column}"]`);
    await context.setOffline(true);
    await cell(1, 0).click();
    await pressBarItem(page, "Stupac", "Poredaj retke uzlazno");
    await expect.poll(cells).toEqual(inOrder);
    await expect(cell(3, 0)).toBeFocused();
    await cell(4, 1).click();
    await pressBarItem(page, "Stupac", "Upiši zbroj brojki iznad");
    await expect.poll(cells).toEqual(withSum);
    await expect(page.locator("[data-table-announce]")).toContainText("Upisan je zbroj 1.219,75.");
    // The cell is taken now: the same command does not write over it.
    await expect(await barItem(page, "Stupac", "Upiši zbroj brojki iznad")).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+z");
    await expect.poll(cells).toEqual(inOrder);
    await page.keyboard.press("Control+z");
    await expect.poll(cells).toEqual(rows);
    await page.keyboard.press("Control+y");
    await page.keyboard.press("Control+y");
    await expect.poll(cells).toEqual(withSum);
    await context.setOffline(false);
    await expect.poll(received(server, "1.219,75"), { timeout: 30_000 }).toBe(true);
    await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 20_000 });
    await page.reload();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect.poll(cells, { timeout: 15_000 }).toEqual(withSum);
  });
}

// ED-POB-92: the picture that replaced its mark is part of the saved work, not only of the page it was pasted into.
test("a picture from a paste from Word is there after a reload, without its mark", async ({ page, context }) => {
  const server = newServer();
  await serve(page, server);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const attachmentId = "33333333-3333-4333-8333-333333333333";
  await page.route("**/api/v1/student/assignments/*/attachments", (route) => {
    const bytes = Buffer.from((route.request().postDataJSON() as { imageBase64: string }).imageBase64, "base64");
    return route.fulfill({ json: { attachmentId, attachmentSha256: createHash("sha256").update(bytes).digest("hex"), mediaType: "image/png", byteSize: bytes.length, pixelWidth: 1, pixelHeight: 1, created: true } });
  });
  const editor = await open(page);
  const figures = editor.locator("figure[data-image]");
  const before = await figures.count();
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await editor.evaluate((el, hex) => {
    const data = new DataTransfer();
    data.setData("text/html", '<p class="MsoNormal">Ogledni uvod u graf.</p><p class="MsoNormal"><img src="file:///C:/Temp/a.png" alt="Graf"></p><p class="MsoNormal">Ogledni nastavak.</p>');
    data.setData("text/plain", "Ogledni uvod u graf.");
    data.setData("text/rtf", `{\\rtf1{\\*\\shppict{\\pict\\pngblip ${hex}}}}`);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, png.toString("hex"));
  await expect(figures).toHaveCount(before + 1);
  await expect.poll(received(server, attachmentId, "Ogledni nastavak."), { timeout: 30_000 }).toBe(true);

  await page.reload();
  await expect(figures).toHaveCount(before + 1, { timeout: 20_000 });
  await expect(editor).toContainText("Ogledni nastavak.");
  await expect(editor).not.toContainText("[Slika nije umetnuta");
  // Another browser holds only what the server took.
  const { fresh, page: again } = await freshBrowser(context, server);
  try {
    await expect((await open(again)).locator("figure[data-image]")).toHaveCount(before + 1);
  } finally {
    await fresh.close();
  }
});

// The tab dies without a word to the page: nothing is flushed, only what was already written is left.
async function crash(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  void cdp.send("Page.crash").catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 200));
  await page.close().catch(() => {});
}

async function reopenedText(context: BrowserContext, server: Server) {
  const page = await context.newPage();
  await serve(page, server);
  const editor = await open(page);
  await page.waitForTimeout(1_000);
  return (await editor.innerText()).replace(/\s+/g, " ");
}

// No commit is answered for good, so what comes back can only be from the journal on this device.
const offlineServer = (): Server => ({ ...newServer(), behaviour: "signed-out" });
const TYPED = "jedan dva tri cetiri pet sest sedam osam devet deset jedanaest";
const keptOf = (text: string) => { let n = TYPED.length; while (n > 0 && !text.includes(TYPED.slice(0, n))) n--; return n; };

test("typing without a pause, then a crash: only the last couple of seconds are lost", async ({ page, context }) => {
  const server = offlineServer();
  await serve(page, server);
  await open(page);
  await typeAtEnd(page, "");
  await page.keyboard.type(TYPED, { delay: 150 }); // no pause of 400 ms: about 9 s
  await crash(context, page);
  // 2 s of waiting plus the write is well under 3 s, which is 20 keys.
  expect(keptOf(await reopenedText(context, server))).toBeGreaterThanOrEqual(TYPED.length - 20);
});

test("a tab sent to the background writes at once, before the typing pause ends", async ({ page, context }) => {
  const server = offlineServer();
  await serve(page, server);
  await open(page);
  await typeAtEnd(page, "");
  await page.waitForTimeout(1_000);
  await page.keyboard.type(TYPED.slice(0, 19), { delay: 30 });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(150); // shorter than the pause that would write anyway
  await crash(context, page);
  expect(keptOf(await reopenedText(context, server))).toBe(19);
});

test("slow writes: the newest text wins, and nothing is written over it by an older one", async ({ page, context }) => {
  const server = offlineServer();
  await serve(page, server);
  await open(page);
  await typeAtEnd(page, "");
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.keyboard.type(TYPED, { delay: 100 }); // several writes start while one still runs
  await page.waitForTimeout(8_000);
  await crash(context, page);
  const text = await reopenedText(context, server);
  expect(text).toContain(TYPED);
  expect(text.split("jedan dva")).toHaveLength(2);
});

// The sign-out comes from another tab while the last words are still on their way to the device. The tab with the work
// hears of it, finishes the sealed write and only then lets the journal's key go.
const LAST = "Sintetične posljednje riječi prije odjave";

/** Every write to the device from now on takes `ms` longer: the seal of a row is what waits. */
const slowSeal = (page: Page, ms: number) => page.evaluate((delay) => {
  const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
  crypto.subtle.encrypt = async (...args: Parameters<typeof encrypt>) => {
    await new Promise((resolve) => setTimeout(resolve, delay));
    return encrypt(...args);
  };
}, ms);

/** Whether some stored row of some database holds the words as they were typed. */
const storedInClear = (page: Page, words: string) => page.evaluate(async (needle) => {
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name!);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const store of Array.from(db.objectStoreNames)) {
      const rows = await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (JSON.stringify(rows).includes(needle)) return true;
    }
    db.close();
  }
  return Object.values(localStorage).some((value) => String(value).includes(needle));
}, words);

for (const { name, slow } of [{ name: "at once", slow: 0 }, { name: "over a slow device", slow: 700 }]) {
  test(`a sign-out in another tab while typing, written ${name}: the last words are on the device, sealed`, async ({ page, context }) => {
    const server = offlineServer();
    await serve(page, server);
    await open(page);
    await typeAtEnd(page, "");
    await page.waitForTimeout(1_000);
    const other = await context.newPage();
    await serve(other, server);
    await other.route("**/api/v1/auth/logout", (route) => route.fulfill({ status: 303, headers: { location: "/" } }));
    await other.goto("/aplikacija/student/moji-zadaci");
    await openAccountMenu(other);
    await other.getByRole("button", { name: "Odjava", exact: true }).click();
    const confirm = other.getByRole("dialog", { name: "Odjava", exact: true }).getByRole("button", { name: "Odjavi se", exact: true });
    await expect(confirm).toBeVisible();
    if (slow) await slowSeal(page, slow);
    await page.bringToFront();
    await page.keyboard.type(LAST);
    await confirm.click();
    await expect(page.getByText(hr.auth.signedOutElsewhere)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".ProseMirror").first()).not.toContainText(LAST);
    await page.waitForTimeout(6_000);
    await expect(page.getByText(hr.auth.signedOutLastTextLost)).toHaveCount(0);
    expect(await storedInClear(page, "posljednje")).toBe(false);
    await page.close({ runBeforeUnload: false });
    // The same person signs in again.
    expect(await reopenedText(context, { ...server, sessionTag: "e".repeat(64) })).toContain(LAST);
  });
}

test("a sign-out in another tab and a device that does not finish the write: the tab says the last text is not saved", async ({ page, context }) => {
  const server = offlineServer();
  await serve(page, server);
  await open(page);
  await typeAtEnd(page, "");
  await page.waitForTimeout(1_000);
  const other = await context.newPage();
  await serve(other, { ...offlineServer(), sessionTag: "a".repeat(64), journalScope: "9".repeat(64) });
  await slowSeal(page, 30_000);
  await page.bringToFront();
  await page.keyboard.type(LAST);
  await other.goto(`/aplikacija${work.path}`);
  await expect(page.getByText(hr.auth.signedOutElsewhere)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(hr.auth.signedOutLastTextLost)).toBeVisible({ timeout: 15_000 });
  expect(await storedInClear(other, "posljednje")).toBe(false);
});

test("another person signs in while typing: the last words stay with the one who typed them", async ({ page, context }) => {
  const server = offlineServer();
  await serve(page, server);
  await open(page);
  await typeAtEnd(page, "");
  await page.waitForTimeout(1_000);
  const other = await context.newPage();
  await serve(other, { ...offlineServer(), sessionTag: "a".repeat(64), journalScope: "9".repeat(64) });
  await slowSeal(page, 700);
  await page.bringToFront();
  await page.keyboard.type(LAST);
  await other.goto(`/aplikacija${work.path}`);
  await expect(page.getByText(hr.auth.signedOutElsewhere)).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(6_000);
  await expect(other.locator(".ProseMirror").first()).not.toContainText(LAST);
  expect(await storedInClear(other, "posljednje")).toBe(false);
  await page.close({ runBeforeUnload: false });
  await other.close({ runBeforeUnload: false });
  expect(await reopenedText(context, { ...server, sessionTag: "e".repeat(64) })).toContain(LAST);
});

// IDN-13: the whole way with a fake sign-in: the link to the work while signed out, the sign-in that ends in the middle of
// writing, and the way back to the same text of the same work. A new sign-in is a new session tag for the same person.
const LOGIN_DONE = "/api/v1/auth/izmisljena-prijava";

async function serveSignIn(page: Page, server: Server) {
  const asked: string[] = [];
  const documents = new Set<string>();
  const writes: string[] = [];
  await serve(page, server);
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && path.startsWith("/api/v1/")) writes.push(`${request.method()} ${path}`);
    if (path === "/api/v1/evidence/commit") documents.add((request.postDataJSON() as { documentId: string }).documentId);
  });
  await page.route("**/api/v1/auth/login**", (route) => {
    const returnTo = new URL(route.request().url()).searchParams.get("returnTo")!;
    asked.push(returnTo);
    return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="hr"><title>AAI@EduHr</title><a href="${LOGIN_DONE}?returnTo=${encodeURIComponent(returnTo)}">Prijavi izmišljenu osobu</a></html>` });
  });
  await page.route(`**${LOGIN_DONE}**`, (route) => {
    server.session = { ended: false, tag: (server.commits.length === 0 ? "a" : "b").repeat(64) };
    server.behaviour = "accept";
    return route.fulfill({ status: 303, headers: { location: new URL(route.request().url()).searchParams.get("returnTo")! } });
  });
  return { asked, documents, writes };
}

/** The fake provider's page, by the keyboard alone. */
async function signIn(page: Page) {
  const link = page.getByRole("link", { name: "Prijavi izmišljenu osobu" });
  await expect(link).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
}

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`IDN-13 ${size.width} px`, () => {
    test.use({ viewport: size });

    test("the link to the work, a sign-in that ends while writing, and the same text of the same work after signing in again", async ({ page }) => {
      const server = newServer();
      server.session = { ended: true, tag: TAG };
      const { asked, documents, writes } = await serveSignIn(page, server);
      const address = `/aplikacija${work.path}`;
      const FIRST = "Sintetična rečenica prije isteka.";
      const LATER = "Sintetična rečenica poslije isteka.";

      await page.goto(address);
      await signIn(page);
      await expect(page).toHaveURL(address);
      expect(asked).toEqual([address]);
      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      await expect(editor).toBeVisible({ timeout: 20_000 });
      await skipGuide(page);
      await typeAtEnd(page, FIRST);
      await expect.poll(received(server, FIRST), { timeout: 30_000 }).toBe(true);

      // The sign-in ends in two steps, so the order is the same every run: first the commits are refused and the page
      // says the sending stopped (the text is on the device by then), then every read is refused as well.
      server.behaviour = "signed-out";
      const sent = server.commits.length;
      await page.keyboard.type(` ${LATER}`);
      await expect(page.getByText("Slanje je zaustavljeno. Tekst je na uređaju.").first()).toBeAttached({ timeout: 20_000 });
      expect(server.commits).toHaveLength(sent);
      await expect(editor).toContainText(LATER);
      server.session = { ended: true, tag: server.session.tag };
      await page.reload();
      await signIn(page);
      await expect(page).toHaveURL(address);
      expect(new Set(asked)).toEqual(new Set([address]));
      expect(asked.length).toBeGreaterThan(1);
      const back = page.locator('.ProseMirror[contenteditable="true"]').first();
      await expect(back).toBeVisible({ timeout: 20_000 });
      await skipGuide(page);
      await expect(back).toContainText(LATER, { timeout: 15_000 });
      await expect.poll(received(server, FIRST, LATER), { timeout: 30_000 }).toBe(true);

      // One work and one copy of each sentence, on the page and on the server.
      const count = (text: string, sentence: string) => text.split(sentence).length - 1;
      for (const sentence of [FIRST, LATER]) {
        expect(count(await back.innerText(), sentence)).toBe(1);
        expect(count(textOf(server.stored.document), sentence)).toBe(1);
      }
      expect(documents.size).toBe(1);
      expect(writes.filter((w) => /\/assignments\/[^/]+\/start$|\/works?$/u.test(w))).toEqual([]);
    });
  });
}
