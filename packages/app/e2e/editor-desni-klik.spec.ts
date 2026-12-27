// NAR-5: a right click on a picture, a formula or a footnote offers what can be done with it, never "Izreži" and the other
// items for selected text. Every value is invented; evidence/open is answered with the shared v4 fixture.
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

const menu = (page: Page) => page.getByRole("menu", { name: "Izbornik teksta" });
const items = (page: Page) => menu(page).getByRole("menuitem");

test("a table cell: rows are added from the menu, with the pointer and with Shift+F10", async ({ page }) => {
  await newLine(page);
  const table = page.locator('.ProseMirror [data-atom="table"]').first();
  await table.scrollIntoViewIfNeeded();
  const rows = await table.locator("tr").count();
  await table.locator('[data-row="1"][data-col="0"]').click({ button: "right" });
  await items(page).filter({ hasText: "Umetni redak ispod" }).click();
  await expect(table.locator("tr")).toHaveCount(rows + 1);
  await table.locator('[data-row="1"][data-col="0"]').focus();
  await page.keyboard.press("Shift+F10");
  await items(page).filter({ hasText: "Ukloni redak" }).click();
  await expect(table.locator("tr")).toHaveCount(rows);
});

test("a picture: its placement window and its caption window open from the menu", async ({ page }) => {
  await newLine(page);
  const picture = page.locator(".ProseMirror figure[data-image]").first();
  await picture.scrollIntoViewIfNeeded();
  await picture.click({ button: "right" });
  await items(page).filter({ hasText: "Položaj slike" }).click();
  await expect(page.getByRole("dialog", { name: "Položaj slike" })).toBeVisible();
  await page.keyboard.press("Escape");
  await picture.click({ button: "right" });
  await items(page).filter({ hasText: "Naslov i izvor" }).click();
  await expect(page.getByRole("dialog", { name: "Natpis slike" })).toBeVisible();
});

test("a picture: Ukloni takes it out and Ctrl+Z gives it back", async ({ page }) => {
  await newLine(page);
  const picture = page.locator(".ProseMirror figure[data-image]");
  const before = await picture.count();
  await picture.first().scrollIntoViewIfNeeded();
  await picture.first().click({ button: "right" });
  await expect(menu(page)).toContainText("Slika");
  await expect(items(page)).toHaveText(["Naslov i izvor", "Položaj slike", "Ukloni"]);
  await items(page).filter({ hasText: "Ukloni" }).click();
  await expect(picture).toHaveCount(before - 1);
  await page.keyboard.press("Control+z");
  await expect(picture).toHaveCount(before);
});

test("a formula: Ukloni is offered, and the items for selected text are not", async ({ page }) => {
  await newLine(page);
  const formula = page.locator(".ProseMirror [data-formula]").first();
  await formula.scrollIntoViewIfNeeded();
  await formula.click({ button: "right" });
  await expect(menu(page)).toContainText("Formula");
  await expect(items(page).filter({ hasText: "Ukloni" })).toHaveCount(1);
  await expect(items(page).filter({ hasText: "Izreži" })).toHaveCount(0);
});

test("a footnote: Otvori shows its text", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Sintetična tvrdnja");
  await page.locator('[data-editor-chrome] button[data-tool="insert"]').click();
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  await dialog.getByLabel("Tekst fusnote").fill("Sintetična bilješka.");
  await dialog.getByRole("button", { name: "Umetni" }).click();
  const mark = page.locator('.ProseMirror > p').nth(1).locator("[data-footnote]");
  await mark.click({ button: "right" });
  await expect(items(page)).toHaveText(["Otvori", "Ukloni"]);
  await items(page).first().click();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText("Sintetična bilješka.").last()).toBeVisible();
  await expect(page.getByRole("button", { name: "Uredi", exact: true })).toBeVisible();
});

test("plain text opens the ring of tools and keeps its own menu on Shift+F10", async ({ page }) => {
  await newLine(page);
  await page.keyboard.type("Obična sintetična rečenica");
  await page.locator(".ProseMirror > p").nth(1).click({ button: "right", position: { x: 40, y: 10 } });
  await expect(page.locator("[data-editor-ring] [role=menu]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await page.keyboard.press("Shift+F10");
  await expect(menu(page)).toContainText("Na ovom mjestu");
});
