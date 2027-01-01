// ED-POB-11: "Zalijepi kao običan tekst" (Mod+Shift+V) from the real clipboard, in the four places of a work: only text
// and paragraphs go in, it is recorded as a paste, one undo takes it back and the work opens again with it. Invented data.
import { clickBarTool } from "./fixtures/bar-tool";
import { LINES, openClipboardWork, putOnClipboard, WEB_HTML, WORD_HTML } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

type Work = Awaited<ReturnType<typeof openClipboardWork>>;
const TEXT = LINES.join("\n");
const PLAIN = "ControlOrMeta+Shift+V";

/** The events that carry the words, once the client has sent them. */
async function recorded({ seen }: Work, words: string) {
  await expect.poll(() => seen.some((event) => event.json.includes(words)), { timeout: 30_000, message: `no event carries ${words}` }).toBe(true);
  return seen.filter((event) => event.json.includes(words));
}

async function onePaste(work: Work) {
  expect((await recorded(work, LINES[1])).map((event) => [event.source, event.external, event.path]))
    .toEqual([["paste", "other", "/api/v1/evidence/commit/paste"]]);
}

async function opensAgainWith(work: Work, words: string) {
  await expect.poll(() => work.stored().includes(words), { timeout: 30_000 }).toBe(true);
  await work.reopen();
}

for (const [from, html] of [["Word", WORD_HTML], ["a page", WEB_HTML]] as const) {
  test(`in the text: only words and paragraphs of ${from}`, async ({ page, context }) => {
    const work = await openClipboardWork(page, context);
    const before = await work.editor.locator(":scope > *").count();
    await work.toEnd();
    await putOnClipboard(page, TEXT, html);
    await page.keyboard.press(PLAIN);
    const last = work.editor.locator(":scope > p");
    await expect(last.nth(-2)).toHaveText(LINES[0]);
    await expect(last.last()).toHaveText(LINES[1]);
    await expect(last.nth(-2).locator("strong, em, a, span[style]")).toHaveCount(0);
    await expect(last.last().locator("strong, em, a, span[style]")).toHaveCount(0);
    await onePaste(work);

    if (from === "Word") {
      await page.keyboard.press("ControlOrMeta+Z");
      await expect(work.editor).not.toContainText(LINES[0]);
      await expect(work.editor).not.toContainText(LINES[1]);
      await expect(work.editor.locator(":scope > *")).toHaveCount(before);
      return;
    }
    await opensAgainWith(work, LINES[1]);
    await expect(work.editor.locator(":scope > p").filter({ hasText: LINES[0] })).toHaveCount(1);
    await expect(work.editor.locator(":scope > p").filter({ hasText: LINES[1] })).toHaveCount(1);
  });
}

test("in the text: a copied table comes as text, and as a table with the ordinary paste", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const tables = work.editor.locator('[data-atom="table"]');
  const before = await tables.count();
  await work.toEnd();
  await putOnClipboard(page, "Mlin\tGodina\nOgledni\t1890");
  await page.keyboard.press(PLAIN);
  await expect(work.editor).toContainText("1890");
  await expect(tables).toHaveCount(before);
  expect((await recorded(work, "1890")).map((event) => event.source)).toEqual(["paste"]);
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(work.editor).not.toContainText("1890");
  await page.keyboard.press("ControlOrMeta+V");
  await expect(tables).toHaveCount(before + 1);
});

test("in a list", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+Shift+8");
  await page.keyboard.type("stavka ");
  // Letters typed within half a second before any paste share its undo; the word here is to stay.
  await page.waitForTimeout(700);
  await putOnClipboard(page, TEXT, WORD_HTML);
  await page.keyboard.press(PLAIN);
  await expect(work.editor).toContainText(`stavka ${LINES[0]}`);
  await expect(work.editor).toContainText(LINES[1]);
  await expect(work.editor.locator("strong, em").filter({ hasText: /podebljani|kosi/u })).toHaveCount(0);
  await onePaste(work);
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(work.editor).not.toContainText(LINES[0]);
  await expect(work.editor).toContainText("stavka");
  await page.keyboard.press("ControlOrMeta+Shift+Z");
  await opensAgainWith(work, LINES[1]);
  await expect(work.editor).toContainText(`stavka ${LINES[0]}`);
});

test("in a cell of a table", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const cell = work.editor.locator('[data-atom="table"] td').last();
  await cell.click();
  await page.keyboard.press("End");
  const before = await cell.innerText();
  await putOnClipboard(page, TEXT, WORD_HTML);
  await page.keyboard.press(PLAIN);
  await expect(cell).toHaveText(`${before}${LINES.join(" ")}`);
  await onePaste(work);
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(cell).toHaveText(before);
  await page.keyboard.press("ControlOrMeta+Shift+Z");
  await opensAgainWith(work, LINES[1]);
  await expect(cell).toHaveText(`${before}${LINES.join(" ")}`);
});

test("in the field of a footnote", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const marks = work.editor.locator("[data-footnote]");
  const before = await marks.count();
  await work.toEnd();
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  const field = dialog.getByLabel("Tekst fusnote");
  await field.click();
  await putOnClipboard(page, TEXT, WORD_HTML);
  await field.press(PLAIN);
  await expect(field).toHaveText(LINES.join(" "));
  await field.press("ControlOrMeta+Z");
  await expect(field).toHaveText("");
  await field.press(PLAIN);
  await dialog.getByRole("button", { name: "Umetni" }).click();
  await expect(marks).toHaveCount(before + 1);
  expect((await recorded(work, LINES[1])).filter((event) => event.source === "editor")).toEqual([]);
  await work.editor.press("ControlOrMeta+Z");
  await expect(marks).toHaveCount(before);
  await work.editor.press("ControlOrMeta+Shift+Z");
  await opensAgainWith(work, LINES[1]);
  await expect(marks).toHaveCount(before + 1);
});

test("an empty clipboard changes and records nothing", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const blocks = await work.editor.locator(":scope > *").count();
  await putOnClipboard(page, "");
  await page.keyboard.press(PLAIN);
  // For 50 ms an empty paste keeps the focus in a field of the editor's own; the word typed after that is all there is.
  await page.waitForTimeout(300);
  await page.keyboard.type("dalje");
  await recorded(work, "d");
  expect(work.seen.map((event) => event.source).filter((source) => source !== "editor")).toEqual([]);
  await expect(work.editor.locator(":scope > *")).toHaveCount(blocks);
  await expect(work.editor.locator(":scope > p").last()).toHaveText("dalje");
});
