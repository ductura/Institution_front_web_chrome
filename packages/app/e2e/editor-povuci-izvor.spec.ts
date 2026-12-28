// ED-POB-84: a source dragged from the panel onto the sheet is cited where it is dropped, with the record, the undo and the
// refusals of "Umetni navod". The drag is the browser's own, made with the real mouse. Every text and source is invented.
// Pictures for docs/snimke/ED-POB-84 are taken with SNIMKE=1.
import { startWithEditorPanel } from "./open-editor-panel";
import { createHash } from "node:crypto";

import type { Locator } from "@playwright/test";

import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme, settle } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { generatedDefaults } from "./fixtures/contract-api";
import { openInEditor } from "./fixtures/long-work";
import { signedCommits } from "./fixtures/signed-commits";
import { id } from "./fixtures/teacher-submitted";
import { expect, type Page, test } from "./fixtures/test";

const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/ED-POB-84" : null;
if (shots) test.use({ deviceScaleFactor: 2 });

const run = (text: string) => ({ type: "text", text, marks: [] });
const SOURCE = { id: id(600), type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga o vrtovima", place: "Zagreb", publisher: "Ogledna naklada" };
const DOCUMENT = Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [SOURCE], nodes: [
  { type: "paragraph", id: id(1), children: [run("Vrt okuplja susjede i traje.")] },
  { type: "paragraph", id: id(2), children: [run("Dogovor drži vrt živim"), { type: "footnote", text: "Ogledna bilješka." }, run(" i poslije.")] },
  { type: "formula", id: id(3), tex: "a+b" },
  { type: "codeBlock", id: id(4), children: [run("ispis vrta")] },
  { type: "table", id: id(5), header: true, stripes: false, landscape: false, rows: [["Vrt", "Godina"], ["Prvi", "2019"]], title: "Ogledni vrtovi" },
  { type: "paragraph", id: id(6), children: [run("Zadnji odlomak.")] },
] }));

type Written = { source: string; steps: unknown };

/** The student's work in the editor with "Izvori" open, and every event the client sends for the record. */
async function openWork(page: Page) {
  const written: Written[] = [];
  await startWithEditorPanel(page);
  const sheet = await openInEditor(page, DOCUMENT);
  const { schemaVersion: _, ...answer } = JSON.parse(String(generatedDefaults().operation("POST", "/api/v1/evidence/open")!.answer!.body));
  await signedCommits(page, { ...answer, documentId: "5b0c2f1e-7a3d-4c9b-8e2f-1a6d4b9c0e11", currentRevision: 1, headSegmentHash: "1".repeat(64),
    lastSequenceTo: 2, lastSignedAt: "2026-11-15T09:00:00.000Z", workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
    documentHash: createHash("sha256").update(DOCUMENT).digest("hex"), document: DOCUMENT.toString("base64") },
  (_revision, events) => { for (const { source, steps } of events) written.push({ source, steps }); });
  await page.reload();
  await expect(sheet).toContainText("Zadnji odlomak.", { timeout: 20_000 });
  await page.getByRole("tab", { name: /^Izvori/u }).click();
  const row = page.locator("[data-literature-entry]");
  await expect(row).toBeVisible();
  return { row, sheet, written };
}

/** The middle of the place right after `text` in `block`, on the screen. */
async function after(block: Locator, text: string) {
  await block.scrollIntoViewIfNeeded();
  return block.evaluate((element, words) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(words);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at + words.length - 1);
      range.setEnd(node, at + words.length);
      const box = range.getBoundingClientRect();
      return { x: box.right - 1, y: box.top + box.height / 2 };
    }
    throw new Error(`no "${words}" in the block`);
  }, text);
}

const middle = async (target: Locator) => {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const line = (page: Page) => page.locator("[data-source-drop]");

/** Takes hold of the row by its text and carries it to a point, without letting go. */
async function carry(page: Page, row: Locator, to: { x: number; y: number }) {
  const box = (await row.boundingBox())!;
  await page.mouse.move(box.x + 6, box.y + 6);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 20, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(line(page)).toHaveCount(1);
}

test("a dropped source is cited there, one undo takes it back, and the record is that of the button", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { row, sheet, written } = await openWork(page);
  await setTheme(page, "dark");
  const first = sheet.locator(":scope > p").first();
  const cited = sheet.locator("[data-citation]");
  // The caret stands elsewhere: the citation goes where it is dropped.
  await sheet.getByText("Zadnji odlomak.").click();

  await carry(page, row, await after(first, "susjede"));
  await expect(line(page)).toBeVisible();
  await settle(page);
  if (shots) await page.screenshot({ path: `${shots}/povlacenje-1440-tamna.png` });
  await page.mouse.up();
  await expect(cited).toHaveCount(1);
  // One space on each side, none doubled: the citation draws its own label, so the text around it is what is read here.
  expect(await cited.evaluate((element) => [element.previousSibling?.textContent, element.nextSibling?.textContent])).toEqual(["Vrt okuplja susjede ", " i traje."]);
  await expect(cited).toHaveAttribute("data-cite-label", "(Oglednić, 2019)");
  await expect(cited).toHaveAttribute("data-source-id", SOURCE.id);
  await expect(line(page)).toHaveCount(0);
  await settle(page);
  await axe(page, info, "povuci-izvor-1440");
  if (shots) await page.screenshot({ path: `${shots}/ispusteno-1440-tamna.png` });

  const inserts = () => written.filter(({ steps }) => JSON.stringify(steps).includes('"citation"'));
  await expect.poll(() => inserts().length, { timeout: 30_000 }).toBe(1);
  const [dropped] = inserts();

  await page.keyboard.press("Control+Z");
  await expect(cited).toHaveCount(0);
  await expect(first).toHaveText("Vrt okuplja susjede i traje.");

  // The same source by the button, at the same place.
  const place = await after(first, "susjede");
  await page.mouse.click(place.x, place.y);
  await row.locator("button[aria-label^='Umetni navod']").click();
  const window = page.getByRole("dialog", { name: "Umetni navod" });
  await window.getByRole("region", { name: "Izvori za navod" }).getByRole("button").first().click();
  await window.locator("button[type=submit]").click();
  await expect(cited).toHaveCount(1);
  await expect.poll(() => inserts().length, { timeout: 30_000 }).toBe(2);
  const pressed = inserts()[1]!;
  expect(dropped!.source).toBe(pressed.source);
  const kinds = ({ steps }: Written) => (steps as { stepType: string; from: number; to: number }[]).map(({ stepType, from, to }) => [stepType, from, to]);
  expect(kinds(dropped!)).toEqual(kinds(pressed));
});

test("a drop where no citation can stand changes nothing", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { row, sheet, written } = await openWork(page);
  const text = await sheet.innerText();
  const places: Record<string, Locator> = {
    formula: sheet.locator("[data-formula], .katex").first(),
    code: sheet.locator("pre").first(),
    cell: sheet.locator("td", { hasText: "Prvi" }).first(),
    caption: sheet.locator("caption").first(),
    footnote: sheet.locator("[data-footnote]").first(),
    "outside the sheet": page.getByRole("tab", { name: /^Izvori/u }),
  };
  for (const [name, target] of Object.entries(places)) {
    await test.step(name, async () => {
      const to = await middle(target);
      await row.scrollIntoViewIfNeeded();
      await carry(page, row, to);
      await expect(line(page)).toBeHidden();
      await page.mouse.up();
      await expect(line(page)).toHaveCount(0);
      expect(await sheet.innerText()).toBe(text);
    });
  }
  expect(written).toEqual([]);
  // The second view takes the place of the panel, so no source can be carried to it.
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /Drugi dio rada/u }).click();
  await expect(page.locator("[data-split-view]")).toBeVisible();
  await expect(row).toBeHidden();
});

test("text is dragged as before, and data from another page brings no source", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { sheet } = await openWork(page);
  const first = sheet.locator(":scope > p").first();
  const second = sheet.locator(":scope > p").nth(1);

  // A word of the text moved inside the text.
  await second.scrollIntoViewIfNeeded();
  await settle(page);
  const word = await after(first, "okuplja");
  const to = await after(second, "Dogovor");
  await page.mouse.dblclick(word.x - 8, word.y);
  await expect.poll(() => page.evaluate(() => String(getSelection()).trim())).toBe("okuplja");
  // The editor counts a press within half a second of the last one as a third click, which marks the paragraph.
  await page.waitForTimeout(700);
  await page.mouse.down();
  await page.mouse.move(word.x, word.y + 8, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(line(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(first).not.toContainText("okuplja");
  await expect(second).toContainText("okuplja");

  // The mark of a source, with no drag from the list on its way, is nobody's: neither this script's nor another page's.
  const before = await sheet.innerText();
  await sheet.evaluate((element, source) => {
    const data = new DataTransfer();
    data.setData("application/x-ductura-source", source);
    const box = element.querySelector("p")!.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, clientX: box.left + 40, clientY: box.top + 8, dataTransfer: data };
    for (const type of ["dragenter", "dragover", "drop"]) element.querySelector("p")!.dispatchEvent(new DragEvent(type, at));
  }, SOURCE.id);
  expect(await sheet.innerText()).toBe(before);
  await expect(sheet.locator("[data-citation]")).toHaveCount(0);
});

test("on a phone the button stays the way to cite", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openInEditor(page, DOCUMENT);
  await setTheme(page, "dark");
  await page.getByRole("navigation", { name: "Dijelovi radnog prostora" }).getByRole("button", { name: "Izvori" }).click();
  const button = page.locator("[data-literature-entry] button[aria-label^='Umetni navod']");
  await button.scrollIntoViewIfNeeded();
  await expect(button).toBeInViewport();
  await settle(page);
  await axe(page, info, "povuci-izvor-390");
  if (shots) await page.screenshot({ path: `${shots}/izvori-390-tamna.png` });
});
