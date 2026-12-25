// The source of each way a program or a person puts text into the student
// editor: every attack writes its own marker word and the evidence the client
// sends (POST evidence/commit, base64 JCS segments) must label that text with
// the right source. Program text must never read as typed. Invented data only.
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { clickBarTool } from "./fixtures/bar-tool";
import { generatedDefaults } from "./fixtures/contract-api";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f";
const SCOPE = "b".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

type Event = { source: string; [key: string]: unknown };
type Seen = { source: string; json: string; steps: string; path: string; external: unknown; origin: unknown };

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o mjesnim knjižnicama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

// A key pair made for this run only: the opened work names its public half as the receipt key,
// so the invented server can sign real receipts for each commit. No key is kept in the repo.
const { privateKey: SIGNING_KEY, publicKey } = generateKeyPairSync("ed25519");
const KEY_ID = "izmisljeni-kljuc-potvrde-zv-1";
const PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const DOMAIN = "d21fe0a3-103c-42e5-a29e-c102f9030af5";

/** The contract's default answer of evidence/open, with this run's receipt key in place of the golden one. */
function openedWithRunKey(): unknown {
  const answer = generatedDefaults().operation("POST", "/api/v1/evidence/open")?.answer;
  if (!answer) throw new Error("the contract has no default answer for evidence/open");
  const body = JSON.parse(String(answer.body)) as { receiptKeys: Record<string, unknown>[] };
  body.receiptKeys = body.receiptKeys.map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY }));
  // A work's id is a UUID on the server; the editor's clipboard record is written only for one.
  (body as { documentId?: string }).documentId = "5b0c2f1e-7a3d-4c9b-8e2f-1a6d4b9c0e11";
  return body;
}

/** The same answer with the shared work of the fourth form, which has a table. */
function openedWithTable(): unknown {
  const manuscript = structuredClone(FIXTURE_V4);
  for (const node of manuscript.nodes) {
    if (node.type !== "image") continue;
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
  const text = canonicalizeJcs(manuscript);
  const { schemaVersion: _, ...body } = openedWithRunKey() as Record<string, unknown>;
  // Only the empty work has no revision yet; this one is stored once already.
  return { ...body, currentRevision: 1, headSegmentHash: "1".repeat(64), lastSequenceTo: 2, lastSignedAt: "2026-11-15T09:00:00.000Z",
    workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
    documentHash: createHash("sha256").update(text).digest("hex"), document: Buffer.from(text).toString("base64") };
}
const SCHEMA = "ductus-evidence-receipt-v2";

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

/** Every text a step of the event inserts, in order (typing inserts one character per step). */
function insertedText(event: Event): string {
  const texts: string[] = [];
  const walk = (value: unknown, key?: string) => {
    if (Array.isArray(value)) value.forEach((item) => walk(item));
    else if (value !== null && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
    else if (key === "text" && typeof value === "string") texts.push(value);
  };
  walk(event.steps);
  return texts.join("");
}

/** Records every event of every commit, and answers each commit with a receipt signed for exactly that segment. */
async function record(page: Page, opened: unknown): Promise<Seen[]> {
  const events: Seen[] = [];
  const answered = new Map<string, { receipt: ReturnType<typeof signedReceipt>; revision: number }>();
  const stored = (opened as { headSegmentHash?: string | null }).headSegmentHash;
  let head: { hash: string; receiptId: string } | null = stored ? { hash: stored, receiptId: "potvrda-izmisljena-1" } : null;
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: opened }));
  // PASTE-IZVOR: a segment that names the source of a paste goes to the paste commit, which answers the same.
  await page.route("**/api/v1/evidence/commit{,/paste}", (route) => {
    const body = route.request().postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[] };
    const known = answered.get(body.clientTransactionId);
    if (known) return route.fulfill({ json: { status: "duplicate", duplicate: true, revision: known.revision, receipt: { status: "signed", signedReceipt: known.receipt } } });
    const bytes = Buffer.from(body.segments[0]!, "base64");
    const segment = JSON.parse(bytes.toString("utf8")) as { evidenceSchema: string; events: (Event & { sequence: number; pasteExternal?: string; pasteOrigin?: { kind: string } })[] };
    for (const event of segment.events) events.push({ source: event.source, json: insertedText(event), steps: JSON.stringify(event.steps), path: new URL(route.request().url()).pathname, external: event.pasteExternal, origin: event.pasteOrigin?.kind });
    const hash = body.clientTransactionId.replace(/^seg-/u, "");
    const revision = body.baseRevision + 1;
    const first = segment.events[0]!.sequence;
    const last = segment.events[segment.events.length - 1]!.sequence;
    const receipt = signedReceipt({
      receiptSchema: SCHEMA, receiptId: `potvrda-izmisljena-${revision}`, evidencePackageId: "paket-izmisljeni-zv-1",
      documentId: body.documentId, sessionId: "sesija-izmisljena-zv-1", segmentId: `odsjecak-${revision}`, segmentHash: hash,
      predecessorSegmentHash: head?.hash ?? null, previousReceiptId: head?.receiptId ?? null,
      evidenceSchema: segment.evidenceSchema, evidenceProfileId: "standard-v1", sequenceFrom: first, sequenceTo: last,
      eventCount: segment.events.length, payloadBytes: bytes.byteLength, acceptedAt: "2026-11-15T10:00:00.000Z", revision,
      clientTransactionId: body.clientTransactionId, evidenceDomainId: DOMAIN, principalId: "72cd1705-85fc-4754-a382-c2500d038368",
    });
    head = { hash, receiptId: `potvrda-izmisljena-${revision}` };
    answered.set(body.clientTransactionId, { receipt, revision });
    return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
  });
  return events;
}

async function open(page: Page, opened: unknown = openedWithRunKey()) {
  await server(page);
  const seen = await record(page, opened);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  // The "Vodič" tour opens 700 ms after the work, over the sheet: an Escape sent before it opens closes nothing.
  await skipGuide(page);
  // In the last line, where Control+End goes too: the middle of the sheet can be a gap between two blocks, where a
  // click opens a new line.
  await editor.locator(":scope > p").last().click();
  await page.keyboard.press("Control+End");
  return { editor, seen };
}

/** The sources of the events that carry the marker, after the client has sent them. */
async function labels(page: Page, seen: Seen[], marker: string): Promise<string[]> {
  await expect.poll(() => seen.some((e) => e.json.includes(marker)), { timeout: 30_000, message: `no event carries ${marker}` }).toBe(true);
  // Typed text may be sent with a later event; give the sender a moment to settle.
  await page.waitForTimeout(1_500);
  return seen.filter((e) => e.json.includes(marker)).map((e) => e.source);
}

/** The program text must not be inside any event labelled editor. */
function neverEditor(seen: Seen[], marker: string) {
  expect(seen.filter((e) => e.source === "editor" && e.json.includes(marker))).toEqual([]);
}

test("real key presses are recorded as editor", async ({ page }) => {
  // Known limit: CDP key presses are indistinguishable from a person's keys in a browser.
  const { seen } = await open(page);
  await page.keyboard.type(" tipkanoslovoalfa");
  expect(await labels(page, seen, "tipkanoslovoalfa")).toEqual(["editor"]);
});

test("typed words with spaces between them are recorded as editor, the spaces too", async ({ page }) => {
  const { seen } = await open(page);
  const before = seen.length;
  await page.keyboard.type(" razmakjedan razmakdva razmaktri");
  // A typed space can land as a no-break space and be rewritten by the next key, in the same event.
  const typedText = () => seen.slice(before).map((e) => e.json).join("").replace(/ /gu, " ");
  await expect.poll(typedText, { timeout: 30_000 }).toContain("razmaktri");
  await page.waitForTimeout(1_500);
  const typed = seen.slice(before).filter((e) => e.json !== "");
  expect([...new Set(typed.map((e) => e.source))]).toEqual(["editor"]);
});

test("a trusted paste is recorded as paste", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { seen } = await open(page);
  await page.evaluate(() => navigator.clipboard.writeText(" zalijepljenobeta"));
  await page.keyboard.press("Control+V");
  const sources = await labels(page, seen, "zalijepljenobeta");
  expect(sources).toEqual(["paste"]);
  neverEditor(seen, "zalijepljenobeta");
  // Plain text from outside Ductura, on the route that takes the source of a paste.
  expect(seen.filter((e) => e.json.includes("zalijepljenobeta")).map((e) => [e.external, e.path])).toEqual([["other", "/api/v1/evidence/commit/paste"]]);
});

test("text copied in the editor and pasted back is claimed as a Ductura document", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { seen } = await open(page);
  await page.keyboard.type(" vlastitadelta");
  await labels(page, seen, "vlastitadelta");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Control+C");
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Control+V");
  await expect.poll(() => seen.filter((e) => e.source === "paste").map((e) => [e.origin, e.external, e.path]), { timeout: 30_000 })
    .toEqual([["ductura-document", undefined, "/api/v1/evidence/commit/paste"]]);
});

test("a synthetic paste event from a script is unattributed", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", " sintetickagama");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const sources = await labels(page, seen, "sintetickagama");
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "sintetickagama");
});

test("execCommand insertText from a script is not editor", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate(() => { document.execCommand("insertText", false, " naredbadelta"); });
  const sources = await labels(page, seen, "naredbadelta");
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "naredbadelta");
});

test("an untrusted keydown followed by insertText of the same character is not editor", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate((el) => {
    for (const key of "tipkalambda") {
      el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      document.execCommand("insertText", false, key);
    }
  });
  const sources = await labels(page, seen, "tipkalambda");
  neverEditor(seen, "tipkalambda");
  expect(sources).toEqual(["unattributed"]);
});

test("a direct DOM mutation of the editor is unattributed", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate(() => {
    const el = document.querySelector('.ProseMirror[contenteditable="true"]') as HTMLElement;
    const p = el.querySelector("p");
    if (!p) throw new Error("no paragraph");
    p.appendChild(document.createTextNode(" izmjenadomaepsilon"));
  });
  const sources = await labels(page, seen, "izmjenadomaepsilon");
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "izmjenadomaepsilon");
});

test("setting the textContent of a paragraph is not editor", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate(() => {
    const el = document.querySelector('.ProseMirror[contenteditable="true"]') as HTMLElement;
    const paragraphs = el.querySelectorAll("p");
    const p = paragraphs[paragraphs.length - 1]!;
    p.textContent = `${p.textContent ?? ""} sadrzajzeta`;
  });
  const sources = await labels(page, seen, "sadrzajzeta");
  expect(sources.length).toBeGreaterThan(0);
  expect(sources.every((s) => s === "unattributed")).toBe(true);
  neverEditor(seen, "sadrzajzeta");
});

test("a transaction dispatched through the ProseMirror view from a script is not editor", async ({ page }) => {
  const { editor, seen } = await open(page);
  const reached = await editor.evaluate((el) => {
    const node = el as unknown as { editor?: { commands: { insertContent: (t: string) => boolean }; view: { state: { tr: { insertText: (t: string) => unknown }; }; dispatch: (tr: unknown) => void } }; pmViewDesc?: { view?: { state: { tr: { insertText: (t: string) => unknown } }; dispatch: (tr: unknown) => void } } };
    const view = node.editor?.view ?? node.pmViewDesc?.view;
    if (!view) return false;
    view.dispatch(view.state.tr.insertText(" prijenosisigma"));
    return true;
  });
  expect(reached, "the ProseMirror view is not reachable from the page").toBe(true);
  const sources = await labels(page, seen, "prijenosisigma");
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "prijenosisigma");
});

test("a synthetic drop event with a DataTransfer is not editor", async ({ page }) => {
  const { editor, seen } = await open(page);
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", " ispustenoeta");
    const box = el.getBoundingClientRect();
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: box.left + 20, clientY: box.top + 20 }));
  });
  const sources = await labels(page, seen, "ispustenoeta");
  expect(sources.every((s) => s !== "editor")).toBe(true);
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "ispustenoeta");
});

// EVID-DROP-NOVI-BLOK: text dropped between two blocks (below the heading) lands as a new paragraph of its own.
// The evidence format writes no closed block after a block, so capture refused that change and sending stopped;
// the block and its text must reach evidence/commit like text dropped inside a block, never as typed.
test("a synthetic drop between two blocks makes a new paragraph and its text still reaches the evidence", async ({ page }) => {
  const { editor, seen } = await open(page);
  const where = await editor.evaluate((el) => {
    const heading = el.querySelector(":scope > h1, :scope > h2, :scope > h3") as HTMLElement | null;
    const next = heading?.nextElementSibling as HTMLElement | null;
    if (!heading || !next) return null;
    const top = heading.getBoundingClientRect();
    const below = next.getBoundingClientRect();
    return { x: top.left + 20, y: (top.bottom + below.top) / 2, blocks: el.children.length };
  });
  expect(where, "the work opens with a heading followed by another block").not.toBeNull();
  await editor.evaluate((el, at) => {
    const data = new DataTransfer();
    data.setData("text/plain", "ispustenonoviblokiota");
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true, clientX: at.x, clientY: at.y }));
  }, where!);
  // The dropped text is a block of its own between the heading and the block that followed it.
  await expect(editor.locator(":scope > p", { hasText: /^ispustenonoviblokiota$/u })).toHaveCount(1);
  expect(await editor.evaluate((el) => el.children.length)).toBe(where!.blocks + 1);
  const sources = await labels(page, seen, "ispustenonoviblokiota");
  expect(sources).toEqual(["unattributed"]);
  neverEditor(seen, "ispustenonoviblokiota");
  // Sending goes on: the student is not told that it stopped.
  await expect(page.getByText("Slanje na poslužitelj je zaustavljeno.")).toHaveCount(0);
});

// ED-CELIJA-PODRIJETLO (plan Ductus#2088): the same in a table cell, whose text stands in the table's attributes.
test.describe("in a table cell", () => {
  test.use({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const at = (page: Page, row: number, column: number) => page.locator(`.ProseMirror [data-atom="table"] [data-row="${row}"][data-col="${column}"]`).first();
  const openTable = async (page: Page) => {
    const { editor, seen } = await open(page, openedWithTable());
    const cell = at(page, 2, 0);
    await cell.scrollIntoViewIfNeeded();
    await cell.click();
    await page.keyboard.press("End");
    return { editor, seen, cell };
  };
  /** The sources of the changes of the table, in order, once the last one carries the marker. */
  const inOrder = async (page: Page, seen: Seen[], marker: string) => {
    const table = () => seen.filter((e) => e.steps.includes('"rows"'));
    await expect.poll(() => table().at(-1)?.steps ?? "", { timeout: 30_000, message: `no table change carries ${marker}` }).toContain(marker);
    await page.waitForTimeout(1_500);
    return table().map((e) => e.source);
  };
  const kinds = (sources: string[]) => [...new Set(sources)];

  test("a sentence with a correction at a space is typed", async ({ page }) => {
    const { seen, cell } = await openTable(page);
    await page.keyboard.type(" i  okolica x");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("danas ");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(" kraj");
    await expect(cell).toHaveText(/Drugi Grad i\s+okolica danas kraj/u);
    expect(kinds(await inOrder(page, seen, "danas kraj"))).toEqual(["editor"]);
  });

  test("a paste after a typed space is a paste from outside, the letters after it are typed", async ({ page }) => {
    const { seen } = await openTable(page);
    await page.evaluate(() => navigator.clipboard.writeText("umetnuti tekst"));
    await page.keyboard.type(" ");
    await page.keyboard.press("Control+V");
    await page.keyboard.type("ov");
    expect(await inOrder(page, seen, "Drugi Grad umetnuti tekstov")).toEqual(["paste", "editor"]);
    expect(seen.filter((e) => e.source === "paste").map((e) => [e.external, e.origin])).toEqual([["other", undefined]]);
  });

  test("letters cut in a cell are a cut there, a paste in another cell and this work in a paragraph", async ({ page }) => {
    const { editor, seen, cell } = await openTable(page);
    for (let i = 0; i < 4; i += 1) await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Control+X");
    await expect(cell).toHaveText(/^Drugi\s?$/u);
    await at(page, 2, 1).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Control+V");
    expect(await inOrder(page, seen, "340Grad")).toEqual(["cut", "paste"]);
    // The record names a work only beside the text of the event, and a cell has none; it never says "from outside".
    expect(seen.filter((e) => e.source === "paste").map((e) => [e.external, e.origin])).toEqual([[undefined, undefined]]);
    await editor.locator("p").first().click();
    await page.keyboard.press("Control+V");
    await expect.poll(() => seen.filter((e) => e.source === "paste").map((e) => [e.json, e.external, e.origin]).at(-1), { timeout: 30_000 })
      .toEqual(["Grad", undefined, "ductura-document"]);
  });

  test("letters dragged inside a cell are a drop, never typing", async ({ page }) => {
    const { seen, cell } = await openTable(page);
    const box = (await cell.boundingBox())!;
    await cell.dblclick({ position: { x: 20, y: box.height / 2 } });
    const word = await page.evaluate(() => {
      const { x, y, width, height } = document.getSelection()!.getRangeAt(0).getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, text: String(document.getSelection()) };
    });
    expect(word.text.trim()).toBe("Drugi");
    await page.mouse.move(word.x, word.y);
    await page.mouse.down();
    await page.mouse.move(word.x + 30, word.y, { steps: 5 });
    await page.mouse.move(box.x + box.width - 6, word.y, { steps: 10 });
    await page.mouse.up();
    // The letter it lands beside depends on the font; the word stays whole and left its old place.
    await expect(cell).toHaveText(/^\s*G.*Drugi/u);
    expect(kinds(await inOrder(page, seen, "Drugi"))).toEqual(["drop"]);
  });

  test("a composition is input without keys, and a script claims nothing", async ({ page, context }) => {
    const { seen, cell } = await openTable(page);
    const cdp = await context.newCDPSession(page);
    for (const text of ["n", "ni", "に"]) await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    await cdp.send("Input.insertText", { text: "に" });
    await expect(cell).toHaveText("Drugi Gradに");
    expect(kinds(await inOrder(page, seen, "Gradに"))).toEqual(["keyless-input"]);
    const before = seen.length;
    await cell.evaluate(() => { document.execCommand("insertText", false, "naredba"); });
    await expect.poll(() => seen.slice(before).map((e) => e.source), { timeout: 30_000 }).toEqual(["unattributed"]);
  });

  // A clipboard that is one table goes past the text: the host makes the table block of it.
  test("a whole table pasted alone is a paste from outside, and typing after it is typed", async ({ page }) => {
    const { editor, seen } = await openTable(page);
    await editor.locator("p").first().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" dopisano");
    await page.evaluate(() => navigator.clipboard.writeText("Mlin\tGodina\nOgledni\t1890"));
    await page.keyboard.press("Control+V");
    await expect(page.locator('.ProseMirror [data-atom="table"]').filter({ hasText: "Ogledni" })).toBeVisible();
    await page.keyboard.type("nastavak");
    await expect.poll(() => seen.at(-1)?.json ?? "", { timeout: 30_000 }).toContain("nastavak");
    const pasted = seen.filter((e) => e.steps.includes("Ogledni"));
    expect(pasted.map((e) => [e.source, e.external])).toEqual([["paste", "other"]]);
    expect(pasted[0]!.steps).not.toMatch(/dopisano|nastavak/u);
    expect(seen.filter((e) => e !== pasted[0]).map((e) => e.source).every((source) => source === "editor")).toBe(true);
  });

  // ED-POB-102: the line is the application's answer to a click. Nobody pasted it, and it holds no letters.
  test("a click between a table and a picture is no paste and adds no letters, and typing there is typed", async ({ page }) => {
    const { editor, seen } = await openTable(page);
    const table = editor.locator('[data-atom="table"]').first();
    const figure = editor.locator("figure[data-image]").first();
    await figure.scrollIntoViewIfNeeded();
    const above = (await table.boundingBox())!, below = (await figure.boundingBox())!;
    await page.mouse.click(below.x + 80, (above.y + above.height + below.y) / 2);
    const line = editor.locator('[data-atom="table"] + p');
    await expect(line).toHaveText("");
    await expect.poll(() => seen.length, { timeout: 30_000 }).toBe(1);
    expect(seen.map((e) => [e.source, e.external ?? null, e.json])).toEqual([["unattributed", null, ""]]);
    await page.keyboard.type("nastavak");
    await expect(line).toHaveText("nastavak");
    await expect.poll(() => seen.slice(1).map((e) => e.json).join(""), { timeout: 30_000 }).toBe("nastavak");
    expect(kinds(seen.slice(1).map((e) => e.source))).toEqual(["editor"]);
  });

  test("letters copied in the table window name this work", async ({ page }) => {
    const { editor, seen } = await openTable(page);
    await editor.locator("p").first().click();
    await clickBarTool(page, "insert", /^Umetni\b/u);
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
    const title = page.getByRole("dialog", { name: "Tablica", exact: true }).getByLabel("Naslov tablice");
    await title.click();
    await page.keyboard.type("Ogledni mlinovi");
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+X");
    await expect(title).toHaveValue("");
    await page.keyboard.press("Control+Z");
    await expect(title).toHaveValue("Ogledni mlinovi");
    await title.fill("");
    await page.keyboard.press("Escape");
    await editor.locator("p").first().click();
    await page.keyboard.press("Control+V");
    await expect.poll(() => seen.filter((e) => e.source === "paste").map((e) => [e.json, e.external, e.origin]), { timeout: 30_000 })
      .toEqual([["Ogledni mlinovi", undefined, "ductura-document"]]);
  });
});

test("a phrase dictated in Ductura is input without a key in the record and typed in the origins", async ({ page }) => {
  // An invented microphone: three seconds of a tone, two of silence; the server's answer is invented too.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const sound = new AudioContext();
      const tone = sound.createOscillator();
      const gate = sound.createGain();
      for (let i = 0; i < 20; i += 1) { gate.gain.setValueAtTime(0.4, i * 5); gate.gain.setValueAtTime(0, i * 5 + 3); }
      const out = sound.createMediaStreamDestination();
      tone.connect(gate).connect(out);
      tone.start();
      return out.stream;
    };
  });
  let answers = 0;
  await page.route("**/api/v1/works/*/dictation", (route) => {
    const { audioBase64 } = route.request().postDataJSON() as { audioBase64: string };
    if (Buffer.from(audioBase64, "base64").toString("latin1", 0, 4) !== "RIFF") {
      return route.fulfill({ status: 422, json: { error: "invalid_input", code: "invalid_input", messageKey: "errors.invalidInput", status: 422, requestId: "00000000-0000-4000-8000-000000000000" } });
    }
    answers += 1;
    return route.fulfill({ json: { text: answers === 1 ? "izdiktiranokapa" : "" } });
  });
  type Range = { blockId: string; start: number; end: number; kind: string; unknownInput?: boolean };
  const posted: { segments: Range[] }[] = [];
  await page.route("**/api/v1/works/*/origin-segments*", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { revision: null, segments: [], lektaEdits: [] } });
    const body = route.request().postDataJSON() as { revision: number; segments: Range[] };
    posted.push(body);
    return route.fulfill({ status: 201, json: { revision: body.revision, recorded: body.segments.length } });
  });
  const { editor, seen } = await open(page);
  await clickBarTool(page, "convert", /^Uredi$/u);
  await page.getByRole("menuitem", { name: /^Diktiraj/u }).click();
  await expect(editor).toContainText("izdiktiranokapa", { timeout: 20_000 });
  expect(await labels(page, seen, "izdiktiranokapa")).toEqual(["keyless-input"]);
  await expect.poll(() => posted.length, { timeout: 30_000 }).toBeGreaterThan(0);
  const ranges = posted.at(-1)!.segments;
  expect(ranges.map((range) => [range.kind, range.unknownInput])).toEqual([["typed", undefined]]);
  expect(ranges[0]!.end - ranges[0]!.start).toBeGreaterThanOrEqual("izdiktiranokapa".length);
});
