// NAR-3, NAR-7: "/" finds a command by the word a student types, without its signs too, and offers the inserts of Umetni.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

/** The work open, with the caret in a new empty line under its first paragraph. */
async function newLine(page: Page) {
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
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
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
  await editor.evaluate(() => new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); }));
  await page.keyboard.press("Enter");
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

test("a word without its signs finds the command, and Enter runs it", async ({ page }) => {
  const editor = await newLine(page);
  const menu = page.getByRole("dialog", { name: "Naredbe" });
  await page.keyboard.type("/biljeska");
  await expect(menu.getByRole("option", { selected: true })).toContainText("/fusnota");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /fusnot/iu })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).not.toContainText("/biljeska");
});

test("a numbered list, the title and a page break come from the slash", async ({ page }) => {
  const editor = await newLine(page);
  const breaks = await editor.locator('[data-atom="pageBreak"], [data-type="pageBreak"], .page-break').count();
  await page.keyboard.type("/numer");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledna prva");
  await expect(editor.locator('[data-block="ordered-item"]', { hasText: "Ogledna prva" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/tekst");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledni odlomak");
  await expect(editor.locator("p", { hasText: "Ogledni odlomak" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/naslov");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ogledni naslov");
  await expect(editor.locator("h1", { hasText: "Ogledni naslov" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("/stranica");
  await expect(page.getByRole("option", { selected: true })).toContainText("/prijelom");
  await page.keyboard.press("Enter");
  await expect(editor.locator('[data-atom="pageBreak"], [data-type="pageBreak"], .page-break')).toHaveCount(breaks + 1);
});

test("Tab in a list item keeps the caret in the text", async ({ page }) => {
  const editor = await newLine(page);
  await page.keyboard.type("- Ogledna stavka");
  await page.keyboard.press("Tab");
  await page.keyboard.type(" i dalje");
  await expect(editor.locator('[data-block="bullet-item"]', { hasText: "Ogledna stavka i dalje" })).toHaveCount(1);
});

test("the lines of a passage from a PDF are joined on the student's click", async ({ page }) => {
  const editor = await newLine(page);
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo se-\r\nlo, a brašno je u platnenim vrećama nosio na sajam u susjedno\r\nmjesto.");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  const joined = editor.locator("p", { hasText: "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo selo, a brašno je u platnenim vrećama nosio na sajam u susjedno mjesto." });
  await expect(joined).toHaveCount(0);
  await page.getByRole("button", { name: "Spoji retke" }).click();
  await expect(joined).toHaveCount(1);
  await expect(page.getByText("Retci su spojeni.")).toBeInViewport({ ratio: 1 });
  await page.keyboard.type(" Dalje.");
  await expect(joined).toContainText("mjesto. Dalje.");
});

for (const width of [1440, 1250, 1050, 400]) test(`the offers after a paste are on the screen at ${width} px`, async ({ page }) => {
  const editor = await newLine(page);
  await page.setViewportSize({ width, height: 900 });
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo se-\r\nlo, a brašno je u platnenim vrećama nosio na sajam u susjedno\r\nmjesto.");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  // Without a click: Playwright would scroll the page to a button the student does not see.
  await expect(page.getByRole("button", { name: "Spoji retke" })).toBeInViewport({ ratio: 1 });
  // The caret stays in the text. Alt+F10 goes to the tool row, and the offer comes right after its tools.
  await expect(editor).toBeFocused();
  await page.keyboard.press("Alt+F10");
  await expect(editor).not.toBeFocused();
  const join = page.getByRole("button", { name: "Spoji retke" });
  let tabs = 0;
  while (tabs < 12 && !(await join.evaluate((el) => el === document.activeElement))) { await page.keyboard.press("Tab"); tabs++; }
  await expect(join).toBeFocused();
  // Esc in the text leaves the paste as it is.
  await editor.focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Spoji retke" })).toHaveCount(0);
  await editor.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Ogledni mlinar je svako jutro mljeo pšenicu i ječam za cijelo selo.");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByText("Zalijepljeno. Što je ovo?")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
