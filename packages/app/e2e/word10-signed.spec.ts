import { installJournalFixture } from "./fixtures/journal";
// ED-E2E-OTPORNOST: the real v4 editor (the host's work page, not the development /#/doc/ one) in the ordinary CI run:
// the network drops in the middle of typing, the sign-in ends, two tabs hold the same work, the page is reloaded.
// Nothing the student typed is lost. The invented server keeps the document of the last evidence/commit it accepted
// (the exact JCS bytes the editor sends) and answers the next evidence/open with it; `behaviour` says how the next
// commits are answered. Every person, text and value is invented.
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { pickAllTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import type { BrowserContext } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { me } from "./fixtures/me";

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
type Server = { stored: { document: string }; commits: string[]; behaviour: Behaviour; displayName?: string | null };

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
    if (path === "/api/v1/evidence/commit") {
      if (server.behaviour === "signed-out") return route.fulfill({ status: 401, json: { status: "unauthenticated" } });
      const body = request.postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[]; document?: string };
      const known = answered.get(body.clientTransactionId);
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
      return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
    }
    // The same sign-in across reloads of one browser, so the device's journal is the one the page opened before.
    if (path === "/api/v1/me") return route.fulfill({ json: me({ roles: ["student"], displayName: server.displayName, institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }) });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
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

for (const width of [1440, 390]) {
  test(`Lekta saves the cover and adds a citation after selected text at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const sentence = "Vrt je procvao.";
    const draft = { schemaVersion: 4, sources: [], nodes: [
      { type: "paragraph", id: manuscript.nodes[1]!.id, children: [{ type: "text", text: sentence, marks: [] }] },
    ] };
    const server = newServer(); const commits = server.commits;
    server.stored.document = Buffer.from(canonicalizeJcs(draft)).toString("base64"); await serve(page,server);
    const editor = await open(page);
    const url = page.url();
    const lekta = page.getByRole("dialog", { name: "Lekta", exact: true });
    const show = async () => {
      if (width === 390) {
        await pickAllTool(page, /^Lekta$/u);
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
    await expect.poll(()=>Buffer.from(server.stored.document,"base64").toString("utf8"),{timeout:30000}).toContain("Ogledna knjiga o vrtovima");
    await expect(chip(page)).toContainText("Spremljeno na poslužitelju", {timeout: 20000});
    const {fresh,page:reopenedPage} = await freshBrowser(page.context(),server);
    try {
      const reopened = await open(reopenedPage);
      await expect(reopened.locator("[data-citation]")).toHaveCount(1);
      await expect(reopenedPage.locator("#bib")).toContainText("Ogledna knjiga o vrtovima");
    } finally { await fresh.close(); }
    await page.screenshot({ path: info.outputPath(`cited-${width}.jpg`), quality: 90, animations: "disabled", caret: "hide" });
    await expect(page).toHaveURL(url);
  });
}
