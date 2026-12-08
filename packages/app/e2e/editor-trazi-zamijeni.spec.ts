// ED-T1: "Traži i zamijeni" in the student editor (a work in the new document form, v4). The find row opens from the toolbar
// button "Traži"; "Zamijeni" changes the shown match, "Zamijeni sve" changes every match in one step, and Ctrl+Z takes that
// step back. The search reaches the text blocks only: a footnote keeps its text in an attribute and a table keeps its cells
// in the fields of one atom, so neither is searched or replaced (find-replace.ts, searchDocument: only text children of
// text blocks count, every other inline node is a stand-in character). Every value is invented; evidence/open is answered
// with the shared v4 fixture as in editor-table-bar.spec.ts.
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

const BODY = "Mlin melje. Mlin stoji.";
const NOTE = "Izmišljena napomena o mlinu: Mlin je star.";

async function openWork(page: Page) {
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
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  // The notes stand under the text only in the footnote system.
  await page.route("**/api/v1/student/assignments/*/text-check-config", (route) => route.fulfill({ json: { enabledCheckIds: [], lektaProfileId: null, citationStyle: "fusnote" } }));
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const lastParagraph = (page: Page) => page.locator('.ProseMirror[contenteditable="true"] > p').last();
const cellOf = (page: Page, row: number, column: number) =>
  page.locator('[data-atom="table"]').first().locator(`[data-row="${row}"][data-col="${column}"]`);

/** Types the invented sentence into the empty last paragraph of the work. */
async function typeBody(page: Page, text: string) {
  await lastParagraph(page).click();
  await page.keyboard.insertText(text);
  await expect(lastParagraph(page)).toHaveText(text);
}

/** Opens the find row from the toolbar and returns its parts. */
async function openFind(page: Page) {
  await page.locator("[data-editor-chrome]").getByRole("button", { name: "Traži", exact: true }).click();
  const row = page.locator("[data-find-replace]");
  await expect(row).toBeVisible();
  return {
    query: row.getByRole("searchbox", { name: "Traži…" }),
    replacement: row.getByRole("textbox", { name: "Zamijeni s" }),
    replaceOne: row.getByRole("button", { name: "Zamijeni", exact: true }),
    replaceAll: row.getByRole("button", { name: "Zamijeni sve" }),
    status: row.getByRole("status"),
  };
}

async function undo(page: Page) {
  await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
  await page.keyboard.press("Control+z");
}

test.use({ viewport: { width: 1440, height: 900 } });

test("Zamijeni changes only the shown match", async ({ page }) => {
  await openWork(page);
  await typeBody(page, BODY);
  const find = await openFind(page);

  await find.query.fill("Mlin");
  await expect(find.status).toHaveText("1 od 2");
  await find.replacement.fill("Vodenica");
  await find.replaceOne.click();

  await expect(lastParagraph(page)).toHaveText("Vodenica melje. Mlin stoji.");
  await expect(find.status).toHaveText("Zamijenjeno: 1.");
});

test("Zamijeni sve changes every match, and Ctrl+Z takes it back in one step", async ({ page }) => {
  await openWork(page);
  await typeBody(page, BODY);
  const find = await openFind(page);

  await find.query.fill("Mlin");
  await expect(find.status).toHaveText("1 od 2");
  await find.replacement.fill("Vodenica");
  await find.replaceAll.click();

  await expect(lastParagraph(page)).toHaveText("Vodenica melje. Vodenica stoji.");
  await expect(find.status).toHaveText("Zamijenjeno: 2.");

  // One undo step: both matches come back together, and the typing before stays.
  await undo(page);
  await expect(lastParagraph(page)).toHaveText(BODY);
  // The status keeps the report of the last replace; searching again finds both matches back.
  await find.query.fill("");
  await find.query.fill("Mlin");
  await expect(find.status).toHaveText("1 od 2");
});

test("a match inside a footnote is not searched: the note keeps its text", async ({ page }) => {
  await openWork(page);
  await typeBody(page, BODY);
  await page.keyboard.press("End");
  await page.locator('[data-editor-chrome] button[data-tool="insert"]').click();
  await page.getByRole("menuitem", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  await dialog.getByLabel("Tekst fusnote").fill(NOTE);
  await dialog.getByRole("button", { name: "Umetni" }).click();
  await expect(dialog).toHaveCount(0);
  const mark = page.locator('.ProseMirror[contenteditable="true"] [data-footnote]');
  await expect(mark).toHaveCount(1);
  await expect(page.locator("#fnlist")).toContainText(NOTE);

  const find = await openFind(page);
  await find.query.fill("Mlin");
  // Intended: the note text lives in the footnote's `text` attribute (atoms-v3.ts, Footnote), not in a text block, so
  // only the two matches of the body count; the "Mlin" of the note is not one of them.
  await expect(find.status).toHaveText("1 od 2");
  await find.replacement.fill("Vodenica");
  await find.replaceAll.click();

  await expect(find.status).toHaveText("Zamijenjeno: 2.");
  await expect(lastParagraph(page)).toContainText("Vodenica melje. Vodenica stoji.");
  await expect(mark).toHaveAttribute("data-text", NOTE);
  await expect(page.locator("#fnlist")).toContainText(NOTE);
});

test("a match inside a table cell is not searched: the cells keep their text", async ({ page }) => {
  await openWork(page);
  await expect(cellOf(page, 1, 0)).toContainText("Izmišljeni Grad");
  await typeBody(page, "Izmišljeni Grad raste.");
  const find = await openFind(page);

  // Intended: a table is one atom whose cells are fields of that atom (extensions-v4.ts, data-atom/data-fields), so the
  // search sees the body match alone. "Drugi Grad" stands only in a cell: nothing is found and nothing can be replaced.
  await find.query.fill("Drugi Grad");
  await expect(find.status).toHaveText("Nema pojava.");
  await expect(find.replaceAll).toBeDisabled();
  await expect(cellOf(page, 2, 0)).toContainText("Drugi Grad");

  await find.query.fill("Izmišljeni Grad");
  await expect(find.status).toHaveText("1 od 1");
  await find.replacement.fill("Novi Grad");
  await find.replaceAll.click();

  await expect(find.status).toHaveText("Zamijenjeno: 1.");
  await expect(lastParagraph(page)).toHaveText("Novi Grad raste.");
  await expect(cellOf(page, 1, 0)).toContainText("Izmišljeni Grad");
});
