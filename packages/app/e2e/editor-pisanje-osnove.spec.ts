// What a student does all the time: insert something, go on typing, comment, fill a table. The text must land where the
// caret was, never in the title of the work or outside the sheet.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { clickBarTool } from "./fixtures/bar-tool";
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

const command = async (page: Page, query: string) => {
  await page.keyboard.type(`/${query}`);
  await expect(page.getByRole("listbox", { name: "Naredbe" }).getByRole("option").first()).toBeVisible();
  await page.keyboard.press("Enter");
};
const title = (page: Page) => page.locator(".ProseMirror h2").first();

// In this work a formula stands right after the new line.
test("typing goes on under a page break and a table, not in the title", async ({ page }) => {
  await newLine(page);
  await command(page, "prijelom");
  await page.keyboard.type("Nova stranica");
  await expect(page.locator('.ProseMirror [data-atom="pageBreak"] ~ p').first()).toHaveText("Nova stranica");
  await page.keyboard.press("Enter");
  await command(page, "tablica");
  const dialog = page.getByRole("dialog", { name: "Tablica" });
  await dialog.getByLabel("Naslov tablice").fill("Ogledne cijene");
  await dialog.getByText("Ćelije i izvor", { exact: true }).click();
  await dialog.locator("[data-table-cells]").fill("A");
  await dialog.getByRole("button", { name: "Dodaj tablicu" }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.type("Ispod tablice");
  await expect(page.locator('.ProseMirror [data-atom="table"] + p').first()).toHaveText("Ispod tablice");
  await expect(title(page)).toHaveText("Kućno kompostiranje");
});

test("Shift+Enter starts a new line and Ctrl+Enter a new page", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("prvi");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("drugi");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.type("treći");
  await expect(page.locator(".ProseMirror p", { hasText: /^prvi$/u })).toHaveCount(1);
  await expect(page.locator('.ProseMirror p:text-is("drugi") + [data-atom="pageBreak"]')).toHaveCount(1);
  await expect(page.locator('.ProseMirror [data-atom="pageBreak"] ~ p').first()).toHaveText("treći");
});

test("a new comment takes what is typed, and the text of the work stays", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Ogledna tvrdnja");
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await page.keyboard.press("Control+Alt+m");
  const field = page.getByRole("dialog", { name: "Novi komentar" }).getByRole("textbox");
  await expect(field).toBeFocused();
  await page.keyboard.type("Provjeriti ovu riječ");
  await expect(field).toHaveValue("Provjeriti ovu riječ");
  await expect(page.locator(".ProseMirror p", { hasText: "Ogledna tvrdnja" })).toBeVisible();
});

test("a footnote and a link take what is typed at once, and typing goes on after them", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Vidi ");
  await command(page, "poveznica");
  const link = page.getByRole("dialog", { name: "Poveznica" });
  await expect(link.getByRole("textbox").first()).toBeFocused();
  await page.keyboard.type("https://primjer.invalid");
  await page.keyboard.press("Tab");
  await page.keyboard.type("stranicu");
  await page.keyboard.press("Enter");
  await expect(link).toHaveCount(0);
  await page.keyboard.type(" i bilješku ");
  await command(page, "fusnota");
  const note = page.getByRole("dialog", { name: "Fusnota" });
  await expect(note.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("Objašnjenje uz tvrdnju");
  await expect(note.getByRole("textbox")).toHaveValue("Objašnjenje uz tvrdnju");
  await note.getByRole("button", { name: "Umetni" }).click();
  await expect(note).toHaveCount(0);
  await page.keyboard.type(" dalje");
  const line = page.locator(".ProseMirror p", { hasText: "Vidi stranicu i bilješku" });
  await expect(line).toContainText(" dalje");
  await expect(line.locator("a")).toHaveText("stranicu");
});

test("Tab in the last cell of a table adds a row and goes on in it", async ({ page }) => {
  await newLine(page);
  const table = page.locator('.ProseMirror [data-atom="table"]').first();
  const rows = await table.locator("tr").count();
  await table.locator("td").last().click();
  await page.keyboard.press("Tab");
  await expect(table.locator("tr")).toHaveCount(rows + 1);
  await page.keyboard.type("Novi grad");
  await expect(table.locator("tr").last().locator("td").first()).toHaveText("Novi grad");
});

test("Tab before the first letter of a paragraph keeps the author in the text", async ({ page }) => {
  const editor = await newLine(page);
  await page.keyboard.press("Tab");
  await page.keyboard.type("Uvučeni odlomak");
  await expect(page.locator(".ProseMirror p", { hasText: /^Uvučeni odlomak$/u })).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");
  await expect(editor).not.toBeFocused();
});

// The first paragraph of this work is one of the versions of a paragraph, so the new line was begun by Enter in it.
test("what is written on after a version of a paragraph stays when that version is kept", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Ogledni nastavak");
  await page.locator(".ProseMirror p").first().click();
  await clickBarTool(page, "convert", /^Uredi$/u);
  await page.getByRole("menuitem", { name: /^Zadrži samo ovu inačicu/u }).click();
  await expect(page.getByText("Zadržana je prikazana inačica. Ostale su obrisane.")).toBeVisible();
  await expect(page.locator(".ProseMirror p", { hasText: /^Ogledni nastavak$/u })).toHaveCount(1);
});

// A table, a picture and a page break stand one after another in this work.
test("the arrows go through a table, a picture and a page break one by one, and never to the title", async ({ page }) => {
  await newLine(page);
  const selected = page.locator(".ProseMirror > .ProseMirror-selectednode");
  const blocks = ['[data-atom="table"]', "figure[data-image]", '[data-atom="pageBreak"]'];
  const at = async (block: string) => {
    await expect(selected).toHaveCount(1);
    await expect(page.locator(`.ProseMirror > ${block}.ProseMirror-selectednode`)).toHaveCount(1);
    await page.waitForTimeout(350); // the browser moves its own caret a moment later
    await expect(selected).toHaveCount(1);
  };
  await page.locator(`.ProseMirror > ${blocks[2]}`).first().click();
  await at(blocks[2]!);
  for (const [back, on] of [["ArrowUp", "ArrowDown"], ["ArrowLeft", "ArrowRight"]] as const) {
    for (const block of [blocks[1]!, blocks[0]!]) { await page.keyboard.press(back); await at(block); }
    for (const block of [blocks[1]!, blocks[2]!]) { await page.keyboard.press(on); await at(block); }
  }
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Iza svega");
  await expect(page.locator(".ProseMirror > p").last()).toContainText("Iza svega");
  await expect(title(page)).toHaveText("Kućno kompostiranje");
});
