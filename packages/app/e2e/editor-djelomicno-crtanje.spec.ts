// ED-DJELOMICNO-CRTANJE: the partial drawing of a long chapter as a person meets it. A paragraph far from the screen is an
// empty placeholder box (long-chapter-window.ts); a paragraph on the screen, or with the caret, is always real text.
// The invented document and the fake server are those of editor-typing-latency.spec.ts (400 paragraphs of 30 words).
import { createHash } from "node:crypto";
import type { CanonicalDocumentV4, NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";


const work = SCREENS.find(({ name }) => name === "student: rad")!;
const WORDS = ("kompost otpad zemlja vlaga zrak crv sloj biljka ostatak kuhinja vrt toplina razgradnja mikroorganizam " +
  "dušik ugljik miris poklopac kanta lišće trava ljuska sirovina tvar uzorak mjerenje razdoblje tjedan količina").split(" ");
const WORDS_PER_PARAGRAPH = 30;
const PARAGRAPHS = 400;
const ATTACHMENT = "00000000-0000-4000-8000-0000000000a1";
const BLOCKS = ":scope > p, :scope > .long-chapter-placeholder";

const nid = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}` as NodeId;

/** Invented text: one heading and `paragraphCount` paragraphs of 30 words (500 give about 15 000 words). */
function longDocument(paragraphCount: number): CanonicalDocumentV4 {
  const nodes: CanonicalDocumentV4["nodes"] = [
    { type: "heading", id: nid(1), level: 1, children: [{ type: "text", text: "Ogledni dugi rad", marks: [] }] },
  ];
  for (let p = 0; p < paragraphCount; p++) {
    const text = Array.from({ length: WORDS_PER_PARAGRAPH }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(" ");
    nodes.push({ type: "paragraph", id: nid(p + 2), children: [{ type: "text", text: `${text}.`, marks: [] }] });
  }
  return { schemaVersion: 4, sources: [], cover: { date: "studeni 2026.", place: "Zagreb", study: "Ogledni studij" }, nodes };
}

async function serve(page: Page, stored: { document: string }, commits: { at: number; length: number }[]) {
  const fake = generatedServer("puno");
  let image: Buffer | null = null;
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    // The uploaded image is kept and read back as it was sent, as the server does.
    if (/\/attachments?(\/|$)/.test(path)) {
      if (request.method() === "POST") image = Buffer.from((JSON.parse(request.postData() ?? "{}") as { imageBase64?: string }).imageBase64 ?? "", "base64");
      if (!image) return route.fulfill({ status: 404, json: { code: "not_found" } });
      const attachmentSha256 = createHash("sha256").update(image).digest("hex");
      const kept = { attachmentId: ATTACHMENT, attachmentSha256, mediaType: "image/png", byteSize: image.length, pixelWidth: null, pixelHeight: null };
      return route.fulfill({ json: request.method() === "POST" ? { ...kept, created: true } : { ...kept, imageBase64: image.toString("base64") } });
    }
    if (path === "/api/v1/evidence/commit") {
      const body = JSON.parse(request.postData() ?? "{}") as { document?: string };
      if (typeof body.document === "string") commits.push({ at: Date.now(), length: body.document.length });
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

test.use({ viewport: { width: 1440, height: 900 } });

async function openLongDocument(page: Page, document: CanonicalDocumentV4 = longDocument(PARAGRAPHS)) {
  const stored = { document: Buffer.from(canonicalizeJcs(document)).toString("base64") };
  await serve(page, stored, []);
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
  await expect.poll(() => editor.locator(BLOCKS).count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
  await editor.locator(":scope > p").first().click();
  // The window settles once the observer has reported: the paragraphs far from the screen become placeholders.
  await expect.poll(() => editor.locator(":scope > .long-chapter-placeholder").count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
  return editor;
}

/** The placeholders that are on the screen (their box meets the viewport) and the real paragraphs that are not drawn at all. */
const onScreen = (page: Page) => page.evaluate(() => {
  const h = window.innerHeight;
  return Array.from(document.querySelectorAll(".ProseMirror > .long-chapter-placeholder")).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < h;
  }).length;
});

test("a long chapter keeps placeholders off the screen, and the text in every block that is shown", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page);
  await expect.poll(() => onScreen(page)).toBe(0);
  const real = await editor.locator(":scope > p").count();
  expect(real).toBeLessThan(PARAGRAPHS / 4);
  // A placeholder holds no text and is named for a screen reader: a group with the first words.
  const placeholder = editor.locator(":scope > .long-chapter-placeholder").nth(100);
  await expect(placeholder).toHaveText("");
  await expect(placeholder).toHaveAttribute("role", "group");
  await expect(placeholder).toHaveAttribute("aria-label", /^Odlomak izvan prikaza: \S+/);
  await expect(placeholder).toHaveAttribute("contenteditable", "false");

  // Scrolling down draws the blocks that come into view before they are seen.
  const height = await editor.evaluate((el) => el.scrollHeight);
  await editor.locator(BLOCKS).last().scrollIntoViewIfNeeded();
  await expect.poll(() => onScreen(page)).toBe(0);
  const shown = await editor.locator(":scope > p").evaluateAll((ps) => ps.filter((p) => { const r = p.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; }).map((p) => (p.textContent ?? "").length));
  expect(shown.length).toBeGreaterThan(0);
  for (const length of shown) expect(length).toBeGreaterThan(100);
  // The page is about as long as it was before: the placeholders keep the height of the paragraphs they stand for.
  const after = await editor.evaluate((el) => el.scrollHeight);
  expect(Math.abs(after - height) / height).toBeLessThan(0.1);
});

test("typing and the keyboard work across the blocks of a long chapter", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page);
  await editor.locator(BLOCKS).nth(Math.floor(PARAGRAPHS / 2)).scrollIntoViewIfNeeded();
  await expect.poll(() => onScreen(page)).toBe(0);
  await editor.locator(":scope > p").nth(8).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" dodatak");
  await expect(editor.locator(":scope > p", { hasText: "dodatak" })).toHaveCount(1);
  // Arrow keys move through the neighbours, which are real, and typing goes where the caret is.
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Zz");
  await expect(editor.locator(":scope > p", { hasText: "Zz" })).toHaveCount(1);
  // The caret to the start and to the end of the chapter: the first and the last block are real text.
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("Prvi");
  await expect(editor.locator(":scope > h1, :scope > p", { hasText: "Prvi" })).toHaveCount(1);
  await page.keyboard.press("Control+End");
  await page.keyboard.type("Zadnji");
  await expect(editor.locator(":scope > p", { hasText: "Zadnji" })).toHaveCount(1);
  await expect(editor.locator(":scope > p").last()).toHaveText(/Zadnji$/);
  await expect(editor.locator(":scope > h1").first()).not.toContainText("Zadnji");
  await expect.poll(() => onScreen(page)).toBe(0);
});

test("select all and copy puts the whole chapter on the clipboard, placeholders included", async ({ page, context }) => {
  test.setTimeout(120_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const editor = await openLongDocument(page);
  await editor.locator(":scope > p").first().click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect((copied.match(/kompost|otpad|zemlja|vlaga|zrak/g) ?? []).length).toBeGreaterThan(PARAGRAPHS * WORDS_PER_PARAGRAPH * (5 / 30) * 0.9);
  expect(copied.split(/\n+/).filter(Boolean).length).toBeGreaterThanOrEqual(PARAGRAPHS);
});

test("a narrower window draws the blocks again and settles on the new width", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page);
  await page.setViewportSize({ width: 1050, height: 900 });
  await expect.poll(() => editor.locator(":scope > .long-chapter-placeholder").count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
  await expect.poll(() => onScreen(page)).toBe(0);
  await page.setViewportSize({ width: 400, height: 800 });
  await expect.poll(() => editor.locator(":scope > .long-chapter-placeholder").count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
  await expect.poll(() => onScreen(page)).toBe(0);
});

test("Shift extends to either end of the long chapter from the same caret", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page);
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("Ž🌿");
  await expect(editor.locator(BLOCKS).last()).toHaveText(/Ž🌿$/u);
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("Č");
  await expect(editor.locator(":scope > h1").first()).toHaveText("ČOgledni dugi rad");
  await page.keyboard.press("Control+Shift+End");
  await page.keyboard.press("Control+Shift+Home");
  // The anchor is still just after Č. Replacing the reversed selection
  // must leave the rest of the heading and all 400 paragraphs untouched.
  await page.keyboard.insertText("Š");
  await expect(editor.locator(":scope > h1").first()).toHaveText("ŠOgledni dugi rad");
  await expect(editor.locator(BLOCKS)).toHaveCount(PARAGRAPHS);
  await page.keyboard.press("Control+End");
  await expect(editor.locator(BLOCKS).last()).toHaveText(/Ž🌿$/u);
});

test.describe("touch in a long chapter", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("a tap and text insertion keep the same paragraph through rotation", async ({ page }) => {
    test.setTimeout(120_000);
    const editor = await openLongDocument(page);
    const paragraph = editor.locator(BLOCKS).first();
    await paragraph.tap();
    await page.keyboard.insertText("Žar🌿");
    await expect(paragraph).toContainText("Žar🌿");
    const before = await paragraph.textContent();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(paragraph).toHaveText(before!);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.insertText("čćđ");
    await expect(paragraph).toHaveText(before!.replace("Žar🌿", "Žar🌿čćđ"));
    await expect(editor.locator(BLOCKS)).toHaveCount(PARAGRAPHS);
  });
});

// ED-POB-19: a long chapter is drawn in part, and the jump to a heading, the search and the print still reach all of it.
const FAR_WORD = "jedinstvenapotvrda";

/** The invented document with a second level heading every 100 paragraphs and one word that occurs only far below. */
function longDocumentWithHeadings(): CanonicalDocumentV4 {
  const document = longDocument(PARAGRAPHS);
  const nodes = document.nodes.flatMap((node, index) => {
    const paragraph = index - 1;
    if (paragraph < 0 || paragraph % 100 !== 0) return [node];
    const heading = { type: "heading" as const, id: nid(1000 + paragraph), level: 2 as const, children: [{ type: "text" as const, text: `Ogledni odjeljak ${paragraph / 100 + 1}`, marks: [] }] };
    return [heading, node];
  });
  const far = nodes.find((node) => node.id === nid(352))!;
  (far as { children: unknown[] }).children = [{ type: "text", text: `Rečenica sadrži ${FAR_WORD} i ništa drugo.`, marks: [] }];
  return { ...document, nodes };
}

const inView = (page: Page, selector: string, text: string) => page.evaluate(([css, wanted]) => Array.from(document.querySelectorAll(css!)).some((el) => {
  const r = el.getBoundingClientRect();
  return (el.textContent ?? "").includes(wanted!) && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}), [selector, text] as const);

test("a heading in the structure opens the place far below, with its text drawn", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page, longDocumentWithHeadings());
  await page.getByRole("navigation", { name: "Naslovi u radu" }).getByRole("button", { name: "1.4. Ogledni odjeljak 4", exact: true }).click();
  await expect.poll(() => inView(page, ".ProseMirror > h2", "Ogledni odjeljak 4")).toBe(true);
  await expect.poll(() => onScreen(page)).toBe(0);
  await page.keyboard.type("Ovdje ");
  await expect(editor.locator(":scope > h2", { hasText: "Ovdje Ogledni odjeljak 4" })).toHaveCount(1);
});

test("the search finds a word in a paragraph that is not drawn and shows it", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page, longDocumentWithHeadings());
  await expect(editor.locator(":scope > p", { hasText: FAR_WORD })).toHaveCount(0);
  await page.keyboard.press("Control+f");
  const find = page.getByRole("search", { name: "Traži" });
  await find.getByRole("searchbox").fill(FAR_WORD);
  await expect(find.getByRole("status")).toHaveText("1 od 1");
  await find.getByRole("searchbox").press("Enter");
  await expect.poll(() => inView(page, '[data-find-hit="active"]', FAR_WORD)).toBe(true);
  await expect.poll(() => onScreen(page)).toBe(0);
});

test("printing draws every paragraph of a long chapter and puts the placeholders back after", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongDocument(page);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(editor.locator(":scope > .long-chapter-placeholder")).toHaveCount(0);
  await expect(editor.locator(":scope > p")).toHaveCount(PARAGRAPHS);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect.poll(() => editor.locator(":scope > .long-chapter-placeholder").count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
});
