// ED-POB-11: a footnote whose whole text was pasted into its field is recorded as a paste, from the real clipboard and in
// each place that takes the text of a note; anything typed in it leaves it not observed, as before. Invented data.
import { clickBarTool, openAllTools } from "./fixtures/bar-tool";
import { LINES, openClipboardWork, putOnClipboard, WORD_HTML } from "./fixtures/clipboard-work";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";

type Work = Awaited<ReturnType<typeof openClipboardWork>>;
const NOTE = LINES.join(" ");
const PASTE = "ControlOrMeta+V";

test.use({ viewport: { width: 1440, height: 900 } });

/** The editor reads where the caret is a moment after a key; a person cannot be faster than that, a test can. */
async function picked(field: Locator, letters: number, end = false) {
  await expect.poll(() => field.evaluate((box, atEnd) => {
    const { doc, selection: { from, to } } = (box as unknown as { editor: { state: { doc: { content: { size: number } }; selection: { from: number; to: number } } } }).editor.state;
    return atEnd && to !== doc.content.size - 1 ? -1 : to - from;
  }, end)).toBe(letters);
}

/** What the events that carry `words` say of themselves, once `count` of them were sent. */
async function recorded({ seen }: Work, words: string, count = 1) {
  const events = () => seen.filter((event) => event.json.includes(words)).map((event) => [event.source, event.external, event.path]);
  await expect.poll(() => events().length, { timeout: 30_000, message: `no ${count} events carry ${words}` }).toBe(count);
  return events();
}
const pasteFrom = (external: string) => ["paste", external, "/api/v1/evidence/commit/paste"];

async function openField(page: Page) {
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  return { dialog, field: dialog.getByLabel("Tekst fusnote"), save: () => dialog.getByRole("button", { name: "Umetni" }).click() };
}

test("in the dialog: a pasted note is one paste, Ctrl+Z takes it back and the work opens again with it", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  const marks = work.editor.locator("[data-footnote]");
  const before = await marks.count();
  await work.toEnd();
  const { field, save } = await openField(page);
  await field.click();
  await putOnClipboard(page, LINES.join("\n"), WORD_HTML);
  await field.press(PASTE);
  await save();
  await expect(marks).toHaveCount(before + 1);
  expect(await recorded(work, NOTE)).toEqual([pasteFrom("word")]);
  await work.editor.press("ControlOrMeta+Z");
  await expect(marks).toHaveCount(before);
  await work.editor.press("ControlOrMeta+Shift+Z");
  await expect(marks).toHaveCount(before + 1);
  expect((await recorded(work, NOTE, 2))[1]![0]).toBe("unattributed");
  await expect.poll(() => work.stored().includes(NOTE), { timeout: 30_000 }).toBe(true);
  await work.reopen();
  await expect(marks).toHaveCount(before + 1);
});

test("in the dialog: a typed note with a pasted link is not called pasted", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const { field, save } = await openField(page);
  await field.click();
  await page.keyboard.type("Vidi ");
  await putOnClipboard(page, "https://primjer.invalid/mlin");
  await field.press(PASTE);
  await save();
  expect((await recorded(work, "Vidi https://primjer.invalid/mlin")).map(([source, external]) => [source, external])).toEqual([["unattributed", undefined]]);
});

const TYPED = "Mlin je sagradio Ogledni.";
for (const [name, keys] of [
  ["typed, copied, pasted over itself and undone", ["A", "C", "V", "Z"]],
  ["typed, cut, pasted back and undone twice", ["A", "X", "V", "Z", "Z"]],
] as const) {
  test(`in the dialog: a note ${name} is not called pasted`, async ({ page, context }) => {
    const work = await openClipboardWork(page, context);
    await work.toEnd();
    const { field, save } = await openField(page);
    await field.click();
    await page.keyboard.type(TYPED);
    for (const key of keys) await field.press(`ControlOrMeta+${key}`);
    await expect(field).toHaveText(TYPED);
    await save();
    expect((await recorded(work, TYPED)).map(([source, external]) => [source, external])).toEqual([["unattributed", undefined]]);
  });
}

test("in the dialog: of two same texts, one pasted and one typed, the one that stays says where it came from", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  for (const [text, leave, expected] of [["Mlin na rijeci.", "typed", ["unattributed", undefined]], ["Vodenica na potoku.", "pasted", ["paste", "other"]]] as const) {
    await work.toEnd();
    const { field, save } = await openField(page);
    await field.click();
    await putOnClipboard(page, text);
    await field.press(PASTE);
    await page.keyboard.type(text);
    await field.press(leave === "typed" ? "Home" : "End");
    for (let left = text.length; left > 0; left -= 1) await field.press(leave === "typed" ? "Shift+ArrowRight" : "Shift+ArrowLeft");
    await picked(field, text.length);
    await field.press("Delete");
    await expect(field).toHaveText(text);
    await save();
    expect((await recorded(work, text)).map(([source, external]) => [source, external])).toEqual([expected]);
  }
});

test("in the small window beside the mark: an addition stays not observed, a whole new text is a paste", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const inserted = await openField(page);
  await inserted.field.fill("Stara napomena.");
  await inserted.save();
  const mark = work.editor.locator('[data-footnote][data-text^="Stara"]');
  const edit = async (target = mark) => {
    await target.dblclick();
    const field = page.getByLabel("Tekst fusnote");
    await expect(field).toBeFocused();
    return field;
  };
  let field = await edit();
  await putOnClipboard(page, " Dodano iz knjige.");
  await field.press("End");
  await picked(field, 0, true);
  await field.press(PASTE);
  await page.getByRole("button", { name: "Spremi", exact: true }).click();
  expect((await recorded(work, "Stara napomena. Dodano iz knjige."))[0]![0]).toBe("unattributed");

  field = await edit();
  await putOnClipboard(page, NOTE, WORD_HTML);
  await field.press("ControlOrMeta+A");
  await field.press(PASTE);
  // A click back into the text keeps what was written, as the button does.
  await work.editor.locator(":scope > p").first().click();
  await expect(work.editor.locator(`[data-footnote][data-text="${NOTE}"]`)).toHaveCount(1);
  expect(await recorded(work, NOTE)).toEqual([pasteFrom("word")]);
});

test("in Svi alati: the text of a note pasted there is a paste too", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const { dialog, list } = await openAllTools(page, "fusnota");
  await list.getByRole("option", { name: /^Fusnota/u }).first().click();
  const field = dialog.locator("textarea");
  await field.click();
  await putOnClipboard(page, "Napomena iz knjige o mlinu.");
  await field.press(PASTE);
  await dialog.locator("[data-pick-run]").click();
  await expect(dialog).toHaveCount(0);
  expect(await recorded(work, "Napomena iz knjige o mlinu.")).toEqual([pasteFrom("other")]);
});

test("in the dialog: a pasted note stays pasted when it is made italic", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const { field, save } = await openField(page);
  await field.click();
  await putOnClipboard(page, LINES.join("\n"), WORD_HTML);
  await field.press(PASTE);
  await field.press("ControlOrMeta+A");
  // Ctrl+A takes the paragraph with both of its ends.
  await picked(field, (await field.textContent())!.length + 2);
  await field.press("ControlOrMeta+I");
  await expect(field.locator("em")).not.toHaveCount(0);
  await save();
  expect(await recorded(work, NOTE)).toEqual([pasteFrom("word")]);
});

test("in the dialog: typed words moved by the pointer are not called dropped", async ({ page, context }) => {
  const work = await openClipboardWork(page, context);
  await work.toEnd();
  const { field, save } = await openField(page);
  await field.click();
  await page.keyboard.type("jedan dva");
  const word = await field.evaluate((box) => {
    const text = box.querySelector("p")!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 6);
    range.setEnd(text, 9);
    const { x, y, width, height } = range.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, start: box.querySelector("p")!.getBoundingClientRect().x + 1 };
  });
  // By keys: a press right after a double click would count as its third.
  await field.press("End");
  for (let step = 0; step < 3; step += 1) await field.press("Shift+ArrowLeft");
  await picked(field, 3);
  await page.mouse.move(word.x, word.y);
  await page.mouse.down();
  await page.mouse.move(word.start, word.y, { steps: 8 });
  await page.mouse.up();
  await expect(field).toHaveText(/^dva/u);
  await save();
  expect((await recorded(work, "jedan")).map(([source, external]) => [source, external])).toEqual([["unattributed", undefined]]);
});
