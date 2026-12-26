import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { REVISION_ZERO_V5_JCS } from "../../editor-core/src/document/document/revision-zero";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

const id = (n: number) => "cccccccc-cccc-4ccc-8ccc-" + String(n).padStart(12, "0");
const changes: [string, V4Edit][] = [
  ["u", s => s.tr.addMark(1, 6, s.schema.marks.underline!.create())],
  ["mark[style]", s => s.tr.addMark(1, 6, s.schema.marks.highlight!.create({ color: "#f2d24b" }))],
  ['[data-atom="inlineFormula"] math', s => s.tr.insert(3, s.schema.nodes.inlineFormula!.create({ tex: "x^{2}" }))],
  ["table td", s => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({
    nodeId: id(1), rows: [["Prvi", "Drugi"], ["Treći", "Četvrti"]], header: true, stripes: true, landscape: false,
  }))],
  ["figure[data-image]", s => s.tr.insert(s.doc.content.size, s.schema.nodes.image!.create({
    nodeId: id(2), title: "Ogledni prikaz", widthPercent: 20, align: "left", landscape: false,
  }))],
  ['[data-rich="formula"] math', s => s.tr.insert(s.doc.content.size, s.schema.nodes.formula!.create({ nodeId: id(3), tex: "x^{2}" }))],
  ["hr", s => s.tr.insert(s.doc.content.size, s.schema.nodes.pageBreak!.create({ nodeId: id(4) }))],
];

for (const role of ["student", "teacher"] as const) {
  test(role + " seeks through all rich document steps and back without losing the player", async ({ page }) => {
    const b = await buildRecordV4([[s => s.tr.insertText("Čitač", 1), ...changes.map(([,edit]) => edit)]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 12,
      record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path + "?promjena=1");
    const player = page.locator("[data-rp-window]");
    const slider = player.getByLabel("Položaj u zapisu");
    const sheet = player.getByRole("document");
    await expect(slider).toHaveValue("1");
    for (const [i, [selector]] of changes.entries()) {
      await slider.press("ArrowRight");
      // A new block and the step that writes its identifier are one change of the replay.
      await expect(slider).toHaveValue(String(i + 2));
      await expect(sheet.locator(selector).first()).toBeAttached();
    }
    await expect(sheet).toContainText("Četvrti");
    await expect(sheet).toContainText("Ogledni prikaz");
    expect(await player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    // The table of every sheet: three strong lines, and faint ones around each cell.
    expect(await sheet.locator('[data-rich="table"]').evaluate((block) => {
      const css = (element: Element) => getComputedStyle(element);
      return [css(block.querySelector("table")!).borderTopStyle, css(block.querySelector("th")!).borderBottomStyle,
        [...block.querySelectorAll("th, td")].every((cell) => css(cell).backgroundImage.includes("linear-gradient") && css(cell).textAlign === "start")];
    })).toEqual(["solid", "solid", true]);
    for (const [selector] of [...changes].reverse()) {
      await slider.press("ArrowLeft");
      await expect(sheet.locator(selector)).toHaveCount(0);
    }
    await expect(slider).toHaveValue("1");
    await expect(sheet).toContainText("Čitač");
  });
}

/** A work of document v5: struck text, alignment, a list down to a deep level and columns of their own width. */
const block = (type: string, n: number, text: string, attrs = {}): V4Edit => s =>
  s.tr.insert(s.doc.content.size, s.schema.nodes[type]!.create({ nodeId: id(n), ...attrs }, s.schema.text(text)));
const v5Changes: V4Edit[] = [
  s => s.tr.insertText("Ogledni uvod u popis koraka.", 1),
  s => s.tr.addMark(1, 8, s.schema.marks.strike!.create()),
  block("paragraph", 11, "Odlomak desno.", { align: "right" }),
  block("bulletItem", 13, "Natuknica"), block("bulletItem", 14, "Natuknica niže", { level: 1 }),
  block("paragraph", 12, "Uvučeni odlomak.", { indent: 2 }),
  ...[0, 1, 2, 3, 8].map((level, i) => block("orderedItem", 20 + i, `Razina ${level + 1}`, level ? { level } : {})),
  s => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({
    nodeId: id(30), rows: [["Usko", "Široko"], ["1", "Ogledni podatak"]], header: true, stripes: false, landscape: false, columnWidths: [50, 150],
  })),
];

for (const [role, width] of [["student", 390], ["teacher", 1440]] as const) {
  test(`${role} plays a v5 work with its formatting at ${width}px`, async ({ page }) => {
    const b = await buildRecordV4([v5Changes], { version: 5 });
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: v5Changes.length,
      record: { startDocument: REVISION_ZERO_V5_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path + "?promjena=1");
    const player = page.locator("[data-rp-window]");
    await player.getByLabel("Položaj u zapisu").press("End");
    const sheet = player.getByRole("document");
    await expect(sheet).toContainText("Ogledni podatak");
    await expect(sheet.locator("s")).toHaveText("Ogledni");
    await expect(sheet.locator(`[data-node-id="${id(11)}"]`)).toHaveCSS("text-align", "right");
    // Read in one go: the sheet is still being fitted to the room it has when it first shows.
    const { left, paper } = await sheet.evaluate((el) => ({
      left: Object.fromEntries([...el.querySelectorAll("[data-node-id]")].map((one) => [one.getAttribute("data-node-id"), one.getBoundingClientRect().left])),
      paper: el.closest("article")!.getBoundingClientRect().width,
    }));
    const [right, indented, first, ...deeper] = [11, 12, 20, 21, 22, 23, 24].map((n) => left[id(n)]!) as [number, number, number, ...number[]];
    const step = deeper[0]! - first;
    expect(step).toBeGreaterThan(8);
    expect(indented - right).toBeCloseTo(2 * step, 0);
    expect(deeper.map((at) => Math.round((at - first) / step))).toEqual([1, 2, 3, 8]);
    expect(left[id(14)]! - left[id(13)]!).toBeCloseTo(step, 0);
    for (const [n, mark] of [[13, "disc"], [14, "circle"]] as const) await expect(sheet.locator(`[data-node-id="${id(n)}"]`)).toHaveCSS("list-style-type", mark);
    if (width === 1440) expect((step / paper) * 21).toBeCloseTo(0.635, 2);
    const cells = sheet.locator("tr").first().locator("th");
    expect((await cells.last().boundingBox())!.width).toBeGreaterThan((await cells.first().boundingBox())!.width * 1.5);
    expect(await player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/reprodukcija-${width}.png` });
  });
}
