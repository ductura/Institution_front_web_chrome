import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { me } from "./fixtures/me";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

// GR-85: on a slow connection the text goes first, then the attachment, and the card says where each one is.
// The real v4 work page against an invented server that signs real receipts, as in editor-otpornost. All data is invented.

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}

// A key pair made for this run only: the opened work names its public half as the receipt key, so the invented server
// signs real receipts. No key is kept in the repo.
const { privateKey: SIGNING_KEY, publicKey } = generateKeyPairSync("ed25519");
const KEY_ID = "izmisljeni-kljuc-potvrde-zv-1";
const PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const SCHEMA = "ductus-evidence-receipt-v2";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const DOMAIN = "d21fe0a3-103c-42e5-a29e-c102f9030af5";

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

/** Answers like the server; `commit` is awaited before a commit is answered (accepted, or refused when it says so), and the order of writes is recorded. */
async function serve(page: Page, log: string[], commit: () => Promise<void | "refused">) {
  const fake = generatedServer("puno");
  let stored = Buffer.from(canonicalizeJcs(manuscript)).toString("base64");
  let head: { hash: string; receiptId: string } | null = null;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      if ((await commit()) === "refused") return route.fulfill({ status: 422, json: { status: "invalid" } });
      const body = request.postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[]; document?: string };
      if (typeof body.document === "string") stored = body.document;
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
      log.push("text");
      return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
    }
    if (path === "/api/v1/me") return route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }) });
    if (path.endsWith("/research-attachments") && request.method() === "POST") {
      log.push("attachment");
      return route.fulfill({ status: 503, json: { status: "unavailable" } });
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path.endsWith("/research-attachments")) {
      // The fixture's work is submitted; here it is still being written.
      const answer = JSON.parse(response.body ?? "{}");
      return route.fulfill({ json: { ...answer, submission: { state: "none", submittedAt: null, manifestSha256: null, attachments: [] } } });
    }
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    result.receiptKeys = (result.receiptKeys as Record<string, unknown>[]).map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY }));
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(Buffer.from(stored, "base64")).digest("hex"), document: stored,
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

async function saveAttachment(page: Page) {
  const tab = page.getByRole("tab", { name: "Rad", exact: true });
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
  await tab.click();
  const row = page.locator("[data-research-attachments]");
  await row.scrollIntoViewIfNeeded();
  await row.getByRole("button").first().click();
  await page.getByRole("button", { name: "Dodaj prilog" }).click();
  await page.locator('input[type="file"][accept^=".csv"]').setInputFiles({ name: "podaci.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2\n") });
  await page.getByRole("textbox", { name: "Naslov" }).fill("Skup za probu");
  await page.getByRole("textbox", { name: /Autor/ }).fill("Horvat, A.");
  await page.getByRole("button", { name: "Spremi prilog" }).click();
}

test("a work nothing was typed into sends the attachment at once", async ({ page }) => {
  const log: string[] = [];
  await serve(page, log, async () => {});
  await open(page);
  await saveAttachment(page);
  await expect.poll(() => log).toEqual(["attachment"]);
});

test("typed text that is still on its way goes before the attachment, and both states are said", async ({ page }) => {
  const log: string[] = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await serve(page, log, () => gate);
  await open(page);
  await typeAtEnd(page, "Rečenica prije priloga");
  await saveAttachment(page);
  await expect(page.getByText("Tekst rada: još se šalje na poslužitelj.")).toBeVisible();
  await expect(page.getByText("Prilog: čeka da tekst ode.")).toBeVisible();
  await page.waitForTimeout(1_500);
  expect(log).toEqual([]);
  release();
  await expect.poll(() => log, { timeout: 15_000 }).toContain("attachment");
  expect(log.indexOf("text")).toBe(0);
});

test("a text the server refuses is said at once, and the attachment goes alone only when asked", async ({ page }) => {
  const log: string[] = [];
  await serve(page, log, async () => "refused");
  await open(page);
  await typeAtEnd(page, "Rečenica koju poslužitelj odbija");
  await saveAttachment(page);
  await expect(page.getByText("Tekst rada: nije potvrđen na poslužitelju i ne šalje se sam.")).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1_500);
  expect(log).toEqual([]);
  await page.getByRole("button", { name: "Pošalji samo prilog" }).click();
  await expect.poll(() => log).toEqual(["attachment"]);
});
