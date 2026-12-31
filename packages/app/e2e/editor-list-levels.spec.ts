// ED-V5-ODLOMAK-WEB: a nested list in a work of document v5. Tab takes an item down to the ninth level and no
// further, every level has its mark and its own indent, and the deepest one still fits a phone. Synthetic text only.
import { createHash } from "node:crypto";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, text: string) => ({ type: "paragraph", id: id(n), children: [{ type: "text", text, marks: [] }] });

async function openWork(page: Page) {
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [paragraph(1, "Ogledni popis koraka."), paragraph(2, "Prvi korak")] });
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
      ...result, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

for (const width of [1440, 390]) {
  test(`Tab nests a list down to the ninth level at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await editor.getByText("Prvi korak").click();
    await page.keyboard.press("ControlOrMeta+Shift+Digit7");
    for (let level = 1; level <= 8; level += 1) {
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.type(`Razina ${level + 1}`);
    }
    await page.keyboard.press("Tab");

    const items = editor.locator("p.ordered-item");
    await expect(items).toHaveCount(9);
    const drawn = await items.evaluateAll((all) => all.map((item) => ({
      level: item.getAttribute("data-level"), mark: item.getAttribute("data-number"), left: item.getBoundingClientRect().left,
    })));
    expect(drawn.map(({ level }) => level)).toEqual([null, "1", "2", "3", "4", "5", "6", "7", "8"]);
    expect(drawn.map(({ mark }) => mark)).toEqual(["1.", "a)", "i.", "1.", "a)", "i.", "1.", "a)", "i."]);
    for (let at = 1; at < drawn.length; at += 1) expect(drawn[at]!.left).toBeGreaterThan(drawn[at - 1]!.left + 8);
    // On the A4 sheet a level is a quarter of an inch, the step of the exported files (editor-core lists/indent-step.ts).
    if (width === 1440) {
      const sheet = (await page.locator(".sheet[data-paged]").first().boundingBox())!.width;
      expect((drawn[8]!.left - drawn[0]!.left) / 8 / sheet * 21).toBeCloseTo(0.635, 2);
    }
    // The deepest item keeps its words on one line, inside the sheet.
    const last = await items.last().evaluate((item) => ({ wide: item.scrollWidth - item.clientWidth, right: item.getBoundingClientRect().right, sheet: item.parentElement!.getBoundingClientRect().right }));
    expect(last.wide).toBeLessThanOrEqual(1);
    expect(last.right).toBeLessThanOrEqual(last.sheet + 1);

    // The same item as a bullet keeps its level and is still set in.
    await page.keyboard.press("ControlOrMeta+Shift+Digit8");
    const bullet = editor.locator('p[data-block="bullet-item"]');
    await expect(bullet).toHaveAttribute("data-level", "8");
    await expect(bullet).toHaveCSS("list-style-type", "square");
    expect((await bullet.boundingBox())!.x).toBeGreaterThan(drawn[7]!.left);
    await page.keyboard.press("ControlOrMeta+Shift+Digit7");

    await page.keyboard.press("Shift+Tab");
    await expect(items.last()).toHaveAttribute("data-level", "7");
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/popis-${width}.png` });
  });
}

test("a numbered list takes (i) and 1.1 from its marker at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const editor = await openWork(page);
  await editor.getByText("Prvi korak").click();
  await page.keyboard.press("ControlOrMeta+Shift+Digit7");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Podkorak");

  const items = editor.locator("p.ordered-item");
  const marks = () => items.evaluateAll((all) => all.map((item) => item.getAttribute("data-number")));
  const choose = async (index: number, style: string) => {
    const box = (await items.nth(index).boundingBox())!;
    // The marker hangs left of the text; a click on it opens the choice of styles.
    await page.mouse.click(box.x + 4, box.y + 8);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: style, exact: true })).toBeVisible();
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.SNIMKA) await page.screenshot({ path: process.env.SNIMKA, animations: "disabled" });
    await dialog.getByRole("button", { name: style, exact: true }).click();
  };

  await choose(0, "1.1");
  await choose(1, "1.1");
  await expect.poll(marks).toEqual(["1", "1.1"]);
  await choose(0, "(i)");
  await expect.poll(marks).toEqual(["(i)", "1.1"]);
});

for (const width of [1440, 390]) {
  test(`a long 1.1 number stays on one line and clear of the text at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await editor.getByText("Prvi korak").click();
    await page.keyboard.press("ControlOrMeta+Shift+Digit7");
    for (let level = 2; level <= 4; level += 1) {
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.type(`Razina ${level}`);
    }
    const items = editor.locator("p.ordered-item");
    await expect(items).toHaveCount(4);
    for (let at = 0; at < 4; at += 1) {
      // A point on the number itself (screen pixels: the sheet may be zoomed); margin dots can sit over parts of it.
      const spot = await items.nth(at).evaluate((item) => {
        const range = document.createRange();
        range.selectNodeContents(item);
        const first = range.getClientRects()[0]!;
        for (let back = 4; back < 40; back += 4) {
          for (const y of [first.bottom - 3, first.top + 3, first.top + first.height / 2]) {
            if (document.elementFromPoint(first.left - back, y) === item) return { x: first.left - back, y };
          }
        }
        return null;
      });
      expect(spot, "some part of the number is clickable").not.toBeNull();
      await page.mouse.click(spot!.x, spot!.y);
      await page.getByRole("dialog").getByRole("button", { name: "1.1", exact: true }).click();
      // The choice can leave the item selected, and the ring over a selection would cover the next number.
      await page.keyboard.press("Escape");
    }
    await expect.poll(() => items.evaluateAll((all) => all.map((item) => item.getAttribute("data-number")))).toEqual(["1", "1.1", "1.1.1", "1.1.1.1"]);
    // The number is a pseudo-element: measure its words in its own font, against the room left for them.
    const room = await items.evaluateAll((all) => all.map((item) => {
      const mark = getComputedStyle(item, "::before");
      const context = document.createElement("canvas").getContext("2d")!;
      context.font = `${mark.fontWeight} ${mark.fontSize} ${mark.fontFamily}`;
      return { wrap: mark.whiteSpace, spare: parseFloat(getComputedStyle(item).paddingLeft) - parseFloat(mark.paddingRight) - context.measureText(item.getAttribute("data-number")!).width };
    }));
    for (const { wrap, spare } of room) {
      expect(wrap).toBe("nowrap");
      expect(spare).toBeGreaterThanOrEqual(0);
    }
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/popis-11-${width}.png` });
  });
}
