import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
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
