import { createHash } from "node:crypto";
import type { CanonicalDocumentV4, NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

// ED-POB-18: a long work as it is really written, with paragraphs of 2 to 12 lines, so that pages also end inside a paragraph.
// Paragraphs far from the screen are empty boxes (long-chapter-window.ts). The pages must not depend on which ones those are.
const work = SCREENS.find(({ name }) => name === "student: rad")!;
const WORDS = ("kompost otpad zemlja vlaga zrak crv sloj biljka ostatak kuhinja vrt toplina razgradnja mikroorganizam " +
  "dušik ugljik miris poklopac kanta lišće trava ljuska sirovina tvar uzorak mjerenje razdoblje tjedan količina").split(" ");
const PARAGRAPHS = 400;
const BLOCKS = ":scope > p, :scope > .long-chapter-placeholder";
const nid = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}` as NodeId;

function longWork(): CanonicalDocumentV4 {
  const nodes: CanonicalDocumentV4["nodes"] = [
    { type: "heading", id: nid(1), level: 1, children: [{ type: "text", text: "Ogledni dugi rad", marks: [] }] },
  ];
  for (let p = 0; p < PARAGRAPHS; p++) {
    const text = Array.from({ length: 20 + (p * 37) % 110 }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(" ");
    nodes.push({ type: "paragraph", id: nid(p + 2), children: [{ type: "text", text: `${text}.`, marks: [] }] });
  }
  return { schemaVersion: 4, sources: [], cover: { date: "studeni 2026.", place: "Zagreb", study: "Ogledni studij" }, nodes };
}

test.use({ viewport: { width: 1440, height: 900 } });

async function openLongWork(page: Page) {
  const bytes = Buffer.from(canonicalizeJcs(longWork()));
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: { ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: bytes.toString("base64") } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
  await expect.poll(() => editor.locator(BLOCKS).count(), { timeout: 30_000 }).toBe(PARAGRAPHS);
  return editor;
}

const boxes = (page: Page) => page.locator(".ProseMirror > .long-chapter-placeholder").count();

/** Where the pages end: the number on each foot and the space left above it. */
const pages = (page: Page) => page.locator(".ProseMirror").first().evaluate((el) =>
  Array.from(el.querySelectorAll<HTMLElement>(".ductura-page-gap"), (gap) => `${gap.textContent} ${gap.style.paddingTop || "0"}`));

/** The pages once two measures in a row agree. */
async function settledPages(page: Page) {
  let before = "";
  await expect.poll(async () => {
    const now = JSON.stringify(await pages(page));
    const same = now === before;
    before = now;
    return same;
  }, { intervals: [700] }).toBe(true);
  return JSON.parse(before) as string[];
}

/** The pages with every paragraph drawn, as for printing; the letter makes the sheet measure again. */
async function pagesFullyDrawn(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect.poll(() => boxes(page)).toBe(0);
  await page.keyboard.type("i");
  const drawn = await settledPages(page);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect.poll(() => boxes(page)).toBeGreaterThan(PARAGRAPHS / 2);
  return drawn;
}

test("the pages of a long work do not depend on which paragraphs are drawn", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongWork(page);
  await expect.poll(() => pages(page).then((p) => p.length)).toBeGreaterThan(50);
  await editor.locator(BLOCKS).first().click();
  await expect.poll(() => boxes(page)).toBeGreaterThan(PARAGRAPHS / 2);
  const drawn = await pagesFullyDrawn(page);
  for (const at of [0, 200, PARAGRAPHS - 1]) {
    await editor.locator(BLOCKS).nth(at).click();
    await page.keyboard.type("i");
    expect(await settledPages(page), `the caret in paragraph ${at}`).toEqual(drawn);
  }
  // Three new lines at the start move every page end, also into paragraphs whose lines were never measured.
  await page.keyboard.press("Control+Home");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  const moved = await settledPages(page);
  expect(moved).not.toEqual(drawn);
  expect(moved).toEqual(await pagesFullyDrawn(page));
});

test("a click is kept when the sheet is drawn before the browser reports it", async ({ page }) => {
  test.setTimeout(120_000);
  const editor = await openLongWork(page);
  await editor.locator(BLOCKS).last().click();
  await expect.poll(() => boxes(page)).toBeGreaterThan(PARAGRAPHS / 2);
  const target = editor.locator(BLOCKS).nth(200);
  await target.scrollIntoViewIfNeeded();
  await expect(target).toHaveText(/\S/);
  // The browser moves the caret at once and tells the editor in a later task; the drawing here comes between the two.
  await page.evaluate(() => window.addEventListener("mousedown", () => setTimeout(() => window.dispatchEvent(new Event("beforeprint"))), { capture: true, once: true }));
  // On its first line: a click on the space between two pages, which can stand in the middle of it, is no click in the text.
  await target.click({ position: { x: 60, y: 10 } });
  await expect.poll(() => boxes(page)).toBe(0);
  await page.keyboard.type("Ovdje");
  await expect(target).toContainText("Ovdje");
  await expect(editor.locator(BLOCKS).last()).not.toContainText("Ovdje");
});
