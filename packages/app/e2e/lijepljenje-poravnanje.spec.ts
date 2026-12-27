// ZAPIS-PORAVNANJE: a real Ctrl+V between paragraphs of different alignment or indent in a v5 work. What reaches the server
// replays to the text on the sheet, and what is typed afterwards reaches it too. Invented texts and server.
import { openClipboardWork, putOnClipboard } from "./fixtures/clipboard-work";
import { expect, test, type Page } from "./fixtures/test";

const paragraph = (n: number, text: string, attrs: object) => ({
  type: "paragraph", id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`, ...attrs,
  children: [{ type: "text", text, marks: [] }],
});
const TWO = "<p>Zalijepljen prvi</p><p>Zalijepljen drugi</p>";
const TWO_JUSTIFIED = TWO.replaceAll("<p>", '<p data-align="justify">');
const HEADING = "<h2>Zalijepljen naslov</h2><p>Zalijepljen odlomak</p>";

/** From behind the first word of the first paragraph to behind the first word of the second. */
async function selectAcross(page: Page) {
  await page.keyboard.press("ControlOrMeta+Home");
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
  for (let i = 0; i < 18; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => page.evaluate(() => getSelection()?.toString().replace(/\s+/gu, " "))).toBe("odlomak rada Drugi");
}
const atStart = (page: Page) => page.keyboard.press("ControlOrMeta+Home");

for (const [name, attrs, html, place, texts] of [
  ["plain paragraphs over two justified ones", { align: "justify" }, TWO, selectAcross, ["Prvi Zalijepljen prvi", "Zalijepljen drugi"]],
  ["justified paragraphs over two plain ones", {}, TWO_JUSTIFIED, selectAcross, ["Prvi Zalijepljen prvi", "Zalijepljen drugi"]],
  ["plain paragraphs over two indented ones", { indent: 1 }, TWO, selectAcross, ["Prvi Zalijepljen prvi", "Zalijepljen drugi"]],
  ["a heading and a paragraph in front of an indented one", { indent: 1 }, HEADING, atStart, ["Zalijepljen naslov", "Zalijepljen odlomak"]],
] as const) {
  test(`${name}: recorded, typed on while it is sent, undone and redone`, async ({ page, context }) => {
    test.setTimeout(90_000);
    const work = await openClipboardWork(page, context, [paragraph(1, "Prvi odlomak rada", attrs), paragraph(2, "Drugi odlomak rada", attrs)]);
    // Every commit waits here until it is let go.
    let waiting = 0;
    let letGo = () => {};
    const held = new Promise<void>((resolve) => { letGo = resolve; });
    await page.route("**/api/v1/evidence/commit{,/paste}", async (route) => {
      waiting += 1;
      await held;
      await route.fallback();
    });
    await work.editor.locator(":scope > p").first().click();
    await place(page);
    await putOnClipboard(page, "Zalijepljeno", html);
    await page.keyboard.press("ControlOrMeta+V");
    for (const text of texts) await expect(work.editor).toContainText(text);
    await expect.poll(() => waiting, { timeout: 30_000 }).toBeGreaterThan(0);
    await work.toEnd();
    await page.keyboard.type(" Usput.");
    expect(work.stored()).not.toContain("Zalijepljen");
    letGo();
    await expect.poll(() => work.stored().includes("Zalijepljen") && work.stored().includes("Usput."), { timeout: 30_000 }).toBe(true);
    // The typing and the paste are undone one after the other, and come back the same way.
    await expect(async () => {
      await page.keyboard.press("ControlOrMeta+Z");
      await expect(work.editor).not.toContainText("Zalijepljen", { timeout: 300 });
    }).toPass();
    await expect(async () => {
      await page.keyboard.press("ControlOrMeta+Shift+Z");
      await expect(work.editor).toContainText("Usput.", { timeout: 300 });
    }).toPass();
    for (const text of texts) await expect(work.editor).toContainText(text);
    await work.toEnd();
    await page.keyboard.type(" Nastavak.");
    await expect.poll(() => work.stored().includes("Nastavak."), { timeout: 30_000 }).toBe(true);
    expect(await work.replayed()).toBe(work.stored());
  });
}
