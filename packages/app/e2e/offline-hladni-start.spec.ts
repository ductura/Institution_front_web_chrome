// NF-S-OFFLINE-WEB-2: work without a network from a cold start. A student opens a work online; the browser is closed
// and opened again without a network: the desk (Moji zadaci) offers only that work, whose text is in her journal on
// this device, and says that a submission needs the network; the editor opens from the journal and she keeps writing,
// the chip saying the text is on the device and waits. When the network returns, the server receives the segments
// through the usual evidence commit. Another person who signed in on the same browser since sees none of it. The
// shell service worker (public/sw.js) is what opens the app offline, so it is allowed here, and the institution
// server is faked on the context too (page.route no longer sees a controlled page's requests). Invented people,
// works and keys only.
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { homeText } from "../src/host/student/home/messages.hr";
import { hostText } from "../src/text";
import { axe } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import type { BrowserContext, Route } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const t = homeText.offline;
const WORK = `/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`;
const HOME = "/aplikacija/student/moji-zadaci";

const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}

type Person = { scope: string; tag: string };
const ANA: Person = { scope: "e".repeat(64), tag: "izmisljena-oznaka-prijave-ana-0071" };
const BOR: Person = { scope: "f".repeat(64), tag: "izmisljena-oznaka-prijave-bor-0072" };
type Server = { stored: string; commits: { document: string | null; segments: number }[]; person: Person };

const newServer = (): Server => ({ stored: Buffer.from(canonicalizeJcs(manuscript)).toString("base64"), commits: [], person: ANA });
const textOf = (document: string) => Buffer.from(document, "base64").toString("utf8");
/** Whether some commit the server received carries every one of the given sentences. */
const received = (server: Server, ...sentences: string[]) => () =>
  server.commits.some(({ document }) => document !== null && sentences.every((s) => textOf(document).includes(s)));

const { privateKey: SIGNING_KEY, publicKey } = generateKeyPairSync("ed25519");
const KEY_ID = "izmisljeni-kljuc-potvrde-hs-1";
const PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const SCHEMA = "ductus-evidence-receipt-v2";
// The evidence domain and author of the contract's vectors (as in editor-otpornost.spec.ts): the receipt keys name them.
const DOMAIN = "d21fe0a3-103c-42e5-a29e-c102f9030af5";
const PRINCIPAL = "72cd1705-85fc-4754-a382-c2500d038368";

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

/** The invented server: the contract's scenario, the session of `server.person`, and an evidence commit that signs. */
async function serve(page: Page, context: BrowserContext, server: Server) {
  const fake = generatedServer("puno");
  const answered = new Map<string, { receipt: ReturnType<typeof signedReceipt>; revision: number }>();
  // The head of the record the server holds, so a later evidence/open (the editor opened again) names it.
  let head: { hash: string; receiptId: string; revision: number; sequenceTo: number } | null = null;
  const handler = (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      const body = request.postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[]; document?: string };
      const known = answered.get(body.clientTransactionId);
      if (known) return route.fulfill({ json: { status: "duplicate", duplicate: true, revision: known.revision, receipt: { status: "signed", signedReceipt: known.receipt } } });
      server.commits.push({ document: typeof body.document === "string" ? body.document : null, segments: body.segments.length });
      if (typeof body.document === "string") server.stored = body.document;
      const bytes = Buffer.from(body.segments[0]!, "base64");
      const segment = JSON.parse(bytes.toString("utf8")) as { evidenceSchema: string; events: { sequence: number }[] };
      const hash = body.clientTransactionId.replace(/^seg-/u, "");
      const revision = body.baseRevision + 1;
      const receiptId = `potvrda-izmisljena-hs-${revision}`;
      const receipt = signedReceipt({
        receiptSchema: SCHEMA, receiptId, evidencePackageId: "paket-izmisljeni-hs-1",
        documentId: body.documentId, sessionId: "sesija-izmisljena-hs-1", segmentId: `odsjecak-hs-${revision}`, segmentHash: hash,
        predecessorSegmentHash: head?.hash ?? null, previousReceiptId: head?.receiptId ?? null,
        evidenceSchema: segment.evidenceSchema, evidenceProfileId: "standard-v1",
        sequenceFrom: segment.events[0]!.sequence, sequenceTo: segment.events[segment.events.length - 1]!.sequence,
        eventCount: segment.events.length, payloadBytes: bytes.byteLength, acceptedAt: "2026-12-19T10:00:00.000Z", revision,
        clientTransactionId: body.clientTransactionId, evidenceDomainId: DOMAIN, principalId: PRINCIPAL,
      });
      head = { hash, receiptId, revision, sequenceTo: segment.events[segment.events.length - 1]!.sequence };
      answered.set(body.clientTransactionId, { receipt, revision });
      return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
    }
    if (path === "/api/v1/me") {
      return route.fulfill({ json: { role: "student", institution: { displayName: "Ogledni fakultet" }, journalScope: server.person.scope, sessionTag: server.person.tag } });
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    result.receiptKeys = (result.receiptKeys as Record<string, unknown>[]).map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY }));
    const bytes = Buffer.from(server.stored, "base64");
    if (head !== null) Object.assign(result, { currentRevision: head.revision, headSegmentHash: head.hash, lastSequenceTo: head.sequenceTo });
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: server.stored,
    } });
  };
  // The context sees the requests of a page the worker controls; the page's own route wins over the fixture's defaults.
  await context.route("**/api/v1/**", handler);
  await page.route("**/api/v1/**", handler);
}

/** Waits until the shell worker controls the page and has kept the app shell. */
async function shellReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
  });
  await expect.poll(() => page.evaluate(async () => Boolean(await caches.match("/aplikacija")))).toBe(true);
}

/**
 * No network. setOffline stops the page's own requests and makes the browser report no network, but not the
 * requests of the service worker, which the context's routes still answer; so the institution server is cut off on
 * the context too (the latest route wins), as a lost network does. `back` gives the network back.
 */
async function networkGone(context: BrowserContext) {
  const cut = (route: Route) => route.abort("internetdisconnected");
  await context.route("**/api/v1/**", cut);
  await context.setOffline(true);
  return async () => {
    await context.unroute("**/api/v1/**", cut);
    await context.setOffline(false);
  };
}

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();
const chip = (page: Page) => page.locator('footer[aria-label="Stanje rada"]').locator("[data-tone]").first();

async function typeAtEnd(page: Page, text: string) {
  await page.locator('.ProseMirror[contenteditable="true"] p').first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${text}`);
}

/** Online: the desk, then the work, where one sentence is written and reaches the server. */
async function opensWorkOnline(page: Page, server: Server, sentence: string) {
  await page.goto(HOME);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
  await shellReady(page);
  await page.goto(WORK);
  await expect(editorOf(page)).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
  await typeAtEnd(page, sentence);
  await expect.poll(received(server, sentence), { timeout: 30_000 }).toBe(true);
  // The receipt is verified here before the browser closes: the work on the device is the server's.
  await expect(chip(page)).toContainText("Spremljeno na poslužitelju", { timeout: 30_000 });
}

test.use({ serviceWorkers: "allow", viewport: { width: 1440, height: 900 } });
test.setTimeout(180_000);

test("closed browser, no network: the desk offers the work opened here, she writes, and the server receives it when the network returns", async ({ page, context }, info) => {
  const server = newServer();
  await serve(page, context, server);
  const BEFORE = "Izmišljena rečenica napisana s mrežom";
  const DURING = "Izmišljena rečenica napisana bez mreže nakon ponovnog otvaranja";
  await opensWorkOnline(page, server, BEFORE);

  // The browser is closed: no page of it is left, its storage, journal and the worker's cache stay.
  await page.close();
  const back = await networkGone(context);
  const cold = await context.newPage();
  const response = await cold.goto(HOME);
  expect(response?.fromServiceWorker()).toBe(true);

  const desk = cold.locator("[data-offline-desk]");
  await expect(desk).toBeVisible({ timeout: 20_000 });
  const links = desk.getByRole("link", { name: /^Nastavi pisati: / });
  await expect(links).toHaveCount(1);
  await expect(desk).toContainText(t.noSubmit);
  await expect(desk).toContainText(t.notHere);
  await axe(cold, info, "stol-bez-mreze");

  await links.first().click();
  await expect(cold).toHaveURL(new RegExp(`${WORK}$`));
  const editor = editorOf(cold);
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(cold);
  await expect(editor).toContainText(BEFORE);
  await typeAtEnd(cold, DURING);
  await expect(editor).toContainText(DURING);
  await expect(chip(cold)).toContainText(/Izvan mreže, spremljeno na uređaju, čeka slanje: \d+ izmjen/, { timeout: 15_000 });
  await expect(chip(cold)).not.toContainText("poslužitelj");
  expect(server.commits.some(({ document }) => document !== null && textOf(document).includes(DURING))).toBe(false);

  const before = server.commits.length;
  await back();
  await expect.poll(received(server, BEFORE, DURING), { timeout: 45_000 }).toBe(true);
  // Each commit carries its segment: what was written offline goes through the evidence commit, not around it.
  expect(server.commits.slice(before).every(({ segments }) => segments > 0)).toBe(true);
  await cold.close();
});

test("another person who signed in on the same browser since sees nothing of the first person's works offline", async ({ page, context }) => {
  const server = newServer();
  await serve(page, context, server);
  await opensWorkOnline(page, server, "Izmišljena rečenica prve osobe");

  // Bor signs in on the same browser and only reads his desk.
  server.person = BOR;
  await page.goto(HOME);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 20_000 });
  await page.close();

  await networkGone(context);
  const cold = await context.newPage();
  for (const path of [HOME, WORK]) {
    await cold.goto(path);
    // The host's screen for a session it cannot read: no desk, no editor, nothing of Ana's work.
    await expect(cold.getByRole("heading", { level: 1 })).toHaveText(hostText.sessionUnavailableTitle, { timeout: 20_000 });
    await expect(cold.locator("[data-offline-desk]")).toHaveCount(0);
    await expect(cold.locator(".ProseMirror")).toHaveCount(0);
  }
  await cold.close();
});
