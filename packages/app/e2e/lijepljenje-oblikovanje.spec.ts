// ED-POB-11: after a real Ctrl+V that lost a part of its look one line says so, in the row of the offers after a paste.
// The paste itself, its record and its undo stay as they were. Invented data.
import { axe, setTheme, settle } from "./a11y/check";
import { LINES, openClipboardWork, putOnClipboard, WEB_HTML, WORD_HTML } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

const TEXT = LINES.join("\n");
const LOST = "Dio oblikovanja nije prenesen.";
const note = (page: Page) => page.locator("[data-paste-offers] [data-paste-format]");

for (const [width, height, theme] of [[1440, 900, "light"], [390, 844, "dark"]] as const) {
  test(`in the text at ${width}px, ${theme}: said beside the other offers, gone with Esc`, async ({ page, context }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    const work = await openClipboardWork(page, context);
    await setTheme(page, theme);
    await work.toEnd();
    // One paragraph from Word: the question about it is asked in the same row.
    await putOnClipboard(page, LINES[0], WORD_HTML.replace(/<p class=MsoNormal>Drugi.*<\/p>/u, ""));
    await page.keyboard.press("ControlOrMeta+V");
    await expect(note(page)).toHaveText(LOST);
    await expect(page.getByRole("group", { name: "Zalijepljeno. Što je ovo?" })).toBeVisible();
    await expect(work.editor.locator(":scope > p").last().locator("strong")).toHaveText("Prvi podebljani");
    await settle(page);
    await axe(page, info, `lijepljenje-oblikovanje-${width}`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(note(page)).toHaveCount(0);
  });
}

test("the paste is recorded, undone and opened again as before", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  await putOnClipboard(page, TEXT, WORD_HTML);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(note(page)).toHaveText(LOST);
  const pasted = () => work.seen.filter((event) => event.json.includes(LINES[1].split(" ").at(-1)!));
  await expect.poll(() => pasted().map((event) => [event.source, event.external]), { timeout: 30_000 }).toEqual([["paste", "word"]]);
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(work.editor).not.toContainText(LINES[0]);
  await expect(note(page)).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+Z");
  await expect.poll(() => work.stored().includes("podebljani"), { timeout: 30_000 }).toBe(true);
  await work.reopen();
  await expect(work.editor).toContainText(LINES[0]);
  await expect(note(page)).toHaveCount(0);
});

test("nothing is said when all of it came over, when plain text was asked for and for an empty clipboard", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const last = work.editor.locator(":scope > p").last();
  await work.toEnd();
  await putOnClipboard(page, TEXT, WEB_HTML);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(work.editor.locator("h2").filter({ hasText: LINES[0] })).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(note(page)).toHaveCount(0);

  await work.toEnd();
  await putOnClipboard(page, TEXT, WORD_HTML);
  await page.keyboard.press("ControlOrMeta+Shift+V");
  await expect(last).toContainText(LINES[1]);
  await page.waitForTimeout(300);
  await expect(note(page)).toHaveCount(0);

  await putOnClipboard(page, "");
  await page.keyboard.press("ControlOrMeta+V");
  await page.waitForTimeout(300);
  await expect(note(page)).toHaveCount(0);
});

test("a justified paragraph from Word says nothing, as the sheet justifies it too; a centred one does", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const paste = async (align: string) => {
    await work.toEnd();
    await page.keyboard.press("Enter");
    await putOnClipboard(page, LINES[0], WORD_HTML.replace(/<p class=MsoNormal>.*<\/p>/su, `<p class=MsoNormal style='text-align:${align}'>${LINES[0]}</p>`));
    await page.keyboard.press("ControlOrMeta+V");
    await expect(work.editor.locator(":scope > p").last()).toHaveText(LINES[0]);
    await page.waitForTimeout(300);
  };
  await paste("justify");
  await expect(work.editor.locator(":scope > p").last()).toHaveCSS("text-align", "justify");
  await expect(note(page)).toHaveCount(0);
  await paste("center");
  await expect(note(page)).toHaveText(LOST);
});

test("in a list and in a cell of a table", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+Shift+8");
  await page.keyboard.type("stavka ");
  await putOnClipboard(page, TEXT, WORD_HTML);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(work.editor).toContainText(`stavka ${LINES[0]}`);
  await expect(note(page)).toHaveText(LOST);

  const cell = work.editor.locator('[data-atom="table"] td').last();
  await cell.click();
  await page.keyboard.press("End");
  await putOnClipboard(page, " mlin", "<p>&nbsp;mlin</p>");
  await page.keyboard.press("ControlOrMeta+V");
  await expect(cell).toContainText("mlin");
  await page.waitForTimeout(300);
  await expect(note(page)).toHaveCount(0);
  await putOnClipboard(page, " vodenica", "<p>&nbsp;<b>vodenica</b></p>");
  await page.keyboard.press("ControlOrMeta+V");
  await expect(cell).toContainText("vodenica");
  await expect(note(page)).toHaveText(LOST);
});
