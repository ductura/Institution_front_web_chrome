import { createHash } from "node:crypto";
import type { CanonicalDocumentV4, NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import type { CommitRequest } from "./fixtures/signed-commits";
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

function longWork(count = PARAGRAPHS): CanonicalDocumentV4 {
  const nodes: CanonicalDocumentV4["nodes"] = [
    { type: "heading", id: nid(1), level: 1, children: [{ type: "text", text: "Ogledni dugi rad", marks: [] }] },
  ];
  for (let p = 0; p < count; p++) {
    const text = Array.from({ length: 20 + (p * 37) % 110 }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(" ");
    nodes.push({ type: "paragraph", id: nid(p + 2), children: [{ type: "text", text: `${text}.`, marks: [] }] });
  }
  return { schemaVersion: 4, sources: [], cover: { date: "studeni 2026.", place: "Zagreb", study: "Ogledni studij" }, nodes };
}

test.use({ viewport: { width: 1440, height: 900 } });

async function openLongWork(page: Page, count = PARAGRAPHS) {
  const bytes = Buffer.from(canonicalizeJcs(longWork(count)));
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
  // The tour may open after the initial wait while a long document is being drawn.
  await page.addLocatorHandler(page.getByRole("button", { name: "Preskoči vodič" }), (button) => button.click(), { noWaitAfter: true });
  await expect.poll(() => editor.locator(BLOCKS).count(), { timeout: 30_000 }).toBe(count);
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

test.describe("inline page gap", () => {
  test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });

  test("a click puts text at the break instead of the heading", async ({ page }) => {
    test.setTimeout(90_000);
    const editor = await openLongWork(page, 24);
    const gap = editor.locator("p > .ductura-page-gap[data-inline]").first();
    await expect(gap).toBeVisible({ timeout: 20_000 });
    await gap.scrollIntoViewIfNeeded();
    await settledPages(page);
    const { index, before, after } = await gap.evaluate((el) => {
      const paragraph = el.parentElement!;
      const range = document.createRange();
      range.selectNodeContents(paragraph);
      range.setEndBefore(el);
      const before = range.toString();
      range.selectNodeContents(paragraph);
      range.setStartAfter(el);
      return { index: Array.from(paragraph.parentElement!.querySelectorAll(":scope > p")).indexOf(paragraph), before, after: range.toString() };
    });
    expect(index).toBeGreaterThanOrEqual(0);
    expect(before.length).toBeGreaterThan(0);
    expect(after.length).toBeGreaterThan(0);
    const target = editor.locator(BLOCKS).nth(index);
    const text = () => target.evaluate((el) => {
      const copy = el.cloneNode(true) as Element;
      copy.querySelectorAll(".ductura-page-gap").forEach((item) => item.remove());
      return copy.textContent;
    });
    const heading = editor.locator("h1").first();
    const title = await heading.textContent();
    await gap.click();
    const [request] = await Promise.all([
      page.waitForRequest("**/api/v1/evidence/commit", { timeout: 15_000 }),
      page.keyboard.type("X"),
    ]);
    expect(await heading.textContent()).toBe(title);
    await expect.poll(text).toBe(before + "X" + after);
    const { document: encoded, segments } = request.postDataJSON() as CommitRequest;
    const saved = JSON.parse(Buffer.from(encoded!, "base64").toString("utf8")) as CanonicalDocumentV4;
    expect(saved.nodes[index + 1]).toMatchObject({ id: nid(index + 2), children: [{ text: before + "X" + after }] });
    const events = segments.flatMap((segment) => JSON.parse(Buffer.from(segment, "base64").toString("utf8")).events);
    expect(events).toMatchObject([{ source: "editor", steps: [{ stepType: "replace", slice: { content: [{ text: "X" }] } }] }]);
    await page.keyboard.press("Control+z");
    await expect.poll(text).toBe(before + after);

    // A tap after moving elsewhere must also allow selecting the next letter.
    await page.keyboard.press("Control+Home");
    await gap.tap();
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(after[0]);
  });
});
