import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

for (const role of ["student", "teacher"] as const) {
  test(role + " limits replay to the selected occurrence or chapter and returns to the work", async ({ page }) => {
    const b = await buildRecordV4([[
      s => s.tr.insertText("Uvod", 1),
      s => s.tr.setBlockType(1, 1, s.schema.nodes.heading!, { nodeId: s.doc.firstChild!.attrs.nodeId, level: 1 }),
      s => s.tr.split(s.doc.content.size - 1, 1, [{ type: s.schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-000000000001" } }]),
      s => s.tr.insertText("Jedna. Druga.", s.doc.content.size - 1),
      s => s.tr.insertText("Jedn", s.doc.content.size - 7, s.doc.content.size - 3),
      s => s.tr.split(s.doc.content.size - 1, 1, [{ type: s.schema.nodes.heading!, attrs: { level: 1, nodeId: "cccccccc-cccc-4ccc-8ccc-000000000002" } }]),
      s => s.tr.insertText("Zaključak", s.doc.content.size - 1),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 7,
      record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path + "?promjena=1");
    const pop = page.locator("[data-rp-window]");
    const sheet = pop.getByRole("document");
    const scope = pop.locator("[data-rp-scope]");
    const whole = pop.getByLabel("Položaj u zapisu");
    const choose = async (name: string) => {
      await scope.click();
      await pop.getByRole("dialog", { name: "Što se reproducira", exact: true }).getByRole("button", { name, exact: true }).click();
      await expect(pop.locator("dialog")).toHaveCount(0);
    };
    await whole.press("End");
    await expect(sheet).toContainText("Jedna. Jedna.");
    await sheet.locator("p [data-replay-text]").first().evaluate(run => {
      const range = document.createRange();
      range.setStart(run.firstChild!, 7);
      range.setEnd(run.firstChild!, 13);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
    await pop.getByRole("button", { name: "Reproduciraj odabir" }).click();
    await expect(scope).toHaveText(/^(Označeni tekst|Odabir \(djelomično\))$/);
    await expect(whole).toHaveAttribute("max", "2");
    await expect(whole).toHaveValue("2");
    await expect(sheet).not.toContainText("Zaključak");
    await choose("Uvod");
    await expect(scope).toHaveText("Uvod");
    await whole.press("End");
    await expect(sheet).not.toContainText("Zaključak");
    await choose("Cijeli rad");
    await whole.press("End");
    await expect(sheet).toContainText("Zaključak");
    await sheet.evaluate(doc => {
      const range = document.createRange();
      range.setStartBefore(doc.querySelector("h1")!);
      range.setEndAfter(doc.querySelector("p")!);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    });
    await pop.getByRole("button", { name: "Reproduciraj odabir" }).click();
    await whole.press("End");
    await expect(sheet).toContainText("Jedna. Jedna.");
    await expect(sheet).not.toContainText("Zaključak");
    await expect(whole).toHaveAttribute("max", "3");
  });
}
