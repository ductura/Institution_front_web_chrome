// ED-T1: footnotes and undo in the student editor (a work in the new document form, v4). "Umetni, Fusnota" inserts a note
// from the dialog, a click on the mark opens it and "Uredi" changes its text; Ctrl+Z takes the changes back one step at a
// time (the edit, the insert) and Ctrl+Shift+Z puts them again. A second test mixes the three places of one work: the
// body text, a footnote and a table (its cells are not typed into, so the table step is "Dodaj redak" of the cell bar),
// and undoes them in reverse order. Every value is invented; evidence/open is answered with the shared v4 fixture as in
// editor-table-bar.spec.ts. Each step sits in its own place of the work (heading, last paragraph, table) so the undo
// history cannot merge two steps into one group.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { clickBarTool } from "./fixtures/bar-tool";
import { pressBarItem, tableBar as bar } from "./fixtures/table-bar";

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

const FIRST_NOTE = "Sintetična prva napomena.";
const SECOND_NOTE = "Sintetična druga napomena.";
const BODY_ADDITION = " (sintetična dopuna)";

async function openWork(page: Page, style: "fusnote" | "apa" = "fusnote") {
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
  // The editor reads the style of the work first, so the fake names it there too, as a server does for the
  // institution's style.
  await page.route("**/api/v1/student/assignments/*/text-check-config", (route) => route.fulfill({ json: { enabledCheckIds: [], lektaProfileId: null, citationStyle: style } }));
  await page.route("**/api/v1/works/*/citation-style", (route) => route.fulfill({ json: { id: null, family: style, confirmed: true } }));
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const marks = (page: Page) => page.locator('.ProseMirror[contenteditable="true"] [data-footnote]');
const notesList = (page: Page) => page.locator("#fnlist");
const heading = (page: Page) => page.locator('.ProseMirror[contenteditable="true"] h2').first();
const lastParagraph = (page: Page) => page.locator('.ProseMirror[contenteditable="true"] > p').last();
const tableRows = (page: Page) => page.locator('[data-atom="table"]').first().locator("tr");

/** Umetni, Fusnota at the requested paragraph (defaults to the empty last paragraph). */
async function insertNote(page: Page, text: string, paragraph = lastParagraph(page)) {
  await paragraph.click();
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  await dialog.getByLabel("Tekst fusnote").fill(text);
  await dialog.getByRole("button", { name: "Umetni" }).click();
  await expect(dialog).toHaveCount(0);
}

/** A click on the mark opens the note; "Uredi" changes its text. */
async function editNote(page: Page, text: string) {
  await marks(page).first().click();
  await page.getByRole("button", { name: "Uredi", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  await dialog.getByLabel("Tekst fusnote").fill(text);
  await dialog.getByRole("button", { name: "Spremi" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Types a few invented words at the end of the heading (a place far from the notes). */
async function typeInHeading(page: Page) {
  await heading(page).click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(BODY_ADDITION);
  await expect(heading(page)).toContainText(BODY_ADDITION);
}

async function undo(page: Page) {
  await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
  await page.keyboard.press("Control+z");
}

async function redo(page: Page) {
  await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
  await page.keyboard.press("Control+Shift+z");
}

test.use({ viewport: { width: 1440, height: 900 } });

test("a footnote is inserted and edited, and Ctrl+Z takes both steps back one at a time", async ({ page }) => {
  await openWork(page);
  await expect(marks(page)).toHaveCount(0);
  await expect(notesList(page)).toHaveCount(0);

  await insertNote(page, FIRST_NOTE);
  await expect(marks(page)).toHaveCount(1);
  await expect(marks(page).first()).toHaveAttribute("data-text", FIRST_NOTE);
  await expect(notesList(page)).toContainText(FIRST_NOTE);

  await typeInHeading(page);

  await editNote(page, SECOND_NOTE);
  await expect(marks(page).first()).toHaveAttribute("data-text", SECOND_NOTE);
  await expect(notesList(page)).toContainText(SECOND_NOTE);

  // Step 1 back: the edit of the note.
  await undo(page);
  await expect(marks(page).first()).toHaveAttribute("data-text", FIRST_NOTE);
  await expect(notesList(page)).toContainText(FIRST_NOTE);
  await expect(notesList(page)).not.toContainText(SECOND_NOTE);
  await expect(heading(page)).toContainText(BODY_ADDITION);

  // Step 2 back: the words in the heading; the note stays.
  await undo(page);
  await expect(heading(page)).not.toContainText(BODY_ADDITION);
  await expect(marks(page)).toHaveCount(1);

  // Step 3 back: the insert; the note and the list under the text are gone.
  await undo(page);
  await expect(marks(page)).toHaveCount(0);
  await expect(notesList(page)).toHaveCount(0);

  // Redo puts the three steps again, in the same order.
  await redo(page);
  await expect(marks(page)).toHaveCount(1);
  await expect(marks(page).first()).toHaveAttribute("data-text", FIRST_NOTE);
  await redo(page);
  await expect(heading(page)).toContainText(BODY_ADDITION);
  await redo(page);
  await expect(marks(page).first()).toHaveAttribute("data-text", SECOND_NOTE);
  await expect(notesList(page)).toContainText(SECOND_NOTE);
});

test("with an author-date style an inserted footnote stands under the text, is edited and leads back to its mark", async ({ page }) => {
  await openWork(page, "apa");
  await expect(notesList(page)).toHaveCount(0);
  await insertNote(page, FIRST_NOTE);
  await expect(notesList(page)).toContainText(FIRST_NOTE);
  await editNote(page, SECOND_NOTE);
  await expect(notesList(page)).toContainText(SECOND_NOTE);
  await expect(page.locator("#bib")).toContainText("APA");
  // The last page's number lies on neither the notes nor "Literatura".
  const number = page.locator("[data-end] .ductura-page-gap__f b");
  await expect(number).toHaveText(/\d/u);
  await expect.poll(async () => {
    const [foot, notes, list] = await Promise.all([number, notesList(page), page.locator("#bib")].map(async (part) => (await part.boundingBox())!));
    return [notes, list].every((box) => box!.y >= foot!.y + foot!.height);
  }).toBe(true);
  await notesList(page).getByRole("button", { name: "Vrati se na bilješku 1 u tekstu" }).click();
  await expect(marks(page).first()).toBeFocused();
});

test("Ctrl+Z undoes body text, a footnote and a table in reverse order, and each place returns to its text", async ({ page }) => {
  await openWork(page);
  const rowsBefore = await tableRows(page).count();
  expect(rowsBefore).toBeGreaterThan(0);

  // 1. the note (last paragraph), 2. the body (heading), 3. the note again, 4. the table (a row more).
  await insertNote(page, FIRST_NOTE);
  await expect(marks(page).first()).toHaveAttribute("data-text", FIRST_NOTE);
  await typeInHeading(page);
  await editNote(page, SECOND_NOTE);
  await expect(marks(page).first()).toHaveAttribute("data-text", SECOND_NOTE);

  const cell = page.locator('[data-atom="table"]').first().locator('[data-row="2"][data-col="0"]');
  await cell.click();
  await expect(bar(page)).toBeVisible();
  await pressBarItem(page, "Redak", "Dodaj redak");
  await expect(tableRows(page)).toHaveCount(rowsBefore + 1);

  await undo(page);
  await expect(tableRows(page)).toHaveCount(rowsBefore);
  await expect(marks(page).first()).toHaveAttribute("data-text", SECOND_NOTE);

  await undo(page);
  await expect(marks(page).first()).toHaveAttribute("data-text", FIRST_NOTE);
  await expect(heading(page)).toContainText(BODY_ADDITION);

  await undo(page);
  await expect(heading(page)).not.toContainText(BODY_ADDITION);
  await expect(marks(page)).toHaveCount(1);

  await undo(page);
  await expect(marks(page)).toHaveCount(0);
  await expect(notesList(page)).toHaveCount(0);
  await expect(tableRows(page)).toHaveCount(rowsBefore);
});

test.describe("touch return from the sheet footnotes", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("returns to the exact marker and keeps it visible through rotation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await openWork(page);
    const firstParagraph = editor.locator(":scope > p").first();
    await insertNote(page, FIRST_NOTE, firstParagraph);
    await insertNote(page, SECOND_NOTE);
    const first = firstParagraph.locator("[data-footnote]");
    const second = lastParagraph(page).locator("[data-footnote]");
    await expect(first).toHaveAttribute("data-text", FIRST_NOTE);
    await expect(second).toHaveAttribute("data-text", SECOND_NOTE);

    const list = notesList(page);
    // The sheet projects notes on a post-typing pause; both must be in the same list.
    await expect(list).toContainText(FIRST_NOTE);
    await expect(list).toContainText(SECOND_NOTE);
    const body = await editor.innerText();
    await list.getByRole("button", { name: "Vrati se na bilješku 1 u tekstu" }).tap();
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();

    await page.setViewportSize({ width: 844, height: 390 });
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();
    await list.getByRole("button", { name: "Vrati se na bilješku 2 u tekstu" }).tap();
    await expect(second).toBeFocused();
    await expect(second).toBeInViewport();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(second).toBeFocused();
    await expect(second).toBeInViewport();
    await expect(editor).toHaveText(body, { useInnerText: true });
    await expect(first).toHaveAttribute("data-text", FIRST_NOTE);
    await expect(second).toHaveAttribute("data-text", SECOND_NOTE);
  });

  // 20 px under the upper edge the middle of the screen is the bare sheet between the notes and the literature.
  for (const below of [50, 20]) test(`the notes ${below} px from the edge stay under the finger while the pages are drawn again after rotation`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await openWork(page);
    await insertNote(page, FIRST_NOTE, editor.locator(":scope > p").first());
    await insertNote(page, SECOND_NOTE);
    const list = notesList(page);
    await expect(list).toContainText(SECOND_NOTE);
    await list.getByRole("button", { name: "Vrati se na bilješku 1 u tekstu" }).tap();
    // The pages follow the new width 250 ms after the screen has turned; the reader is at the notes before that.
    await page.evaluate((below) => {
      const seen: number[] = [];
      (window as unknown as { seen: number[] }).seen = seen;
      const notes = document.getElementById("fnlist")!;
      const watch = () => { seen.push(notes.getBoundingClientRect().top); if (seen.length < 90) requestAnimationFrame(watch); };
      window.addEventListener("resize", () => setTimeout(() => {
        const port = notes.closest("[data-work-scroll]")!;
        port.scrollBy({ top: notes.getBoundingClientRect().top - port.getBoundingClientRect().top - below, behavior: "instant" });
        requestAnimationFrame(watch);
      }, 80), { once: true });
    }, below);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("main > .sheet[data-paged]")).toHaveCount(1);
    const places = () => page.evaluate(() => (window as unknown as { seen: number[] }).seen);
    await expect.poll(async () => (await places()).length).toBe(90);
    const seen = await places();
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(3);
  });

  test("a keyboard that shortens the screen leaves the text where it is", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await openWork(page);
    const paragraph = editor.locator(":scope > p").first();
    await paragraph.evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
    // Inside the scrollport: the bar above it is lower on a short screen.
    const top = () => paragraph.evaluate((element) =>
      element.getBoundingClientRect().top - element.closest("[data-work-scroll]")!.getBoundingClientRect().top);
    const before = await top();
    for (const height of [500, 844]) {
      await page.setViewportSize({ width: 390, height });
      // Longer than the pause after which the pages are measured again.
      await page.waitForTimeout(600);
      expect(Math.abs(await top() - before)).toBeLessThan(3);
    }
  });
});
