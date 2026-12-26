import { GOLDEN_IDS, goldenRecord } from "../../../src/client/replay-record/golden-records.fixture";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const id of GOLDEN_IDS) {
  test("both roles see the finished " + id + " work before and after reload", async ({ page }) => {
    test.setTimeout(90_000);
    const { record, paragraphs, sessions } = await goldenRecord(id);
    const { documentId, sequenceTo } = JSON.parse(record.segments.at(-1)!) as { documentId: string; sequenceTo: number };
    const fixture = { workId: documentId, record, total: sequenceTo, sessions: sessions.map(s => s.lastIndex - s.firstIndex + 1) };
    const sheet = page.locator("[data-rp-window]").getByRole("document");
    let reference: string[] | undefined;
    for (const role of ["student", "teacher"] as const) {
      const { path } = await serveReplay(page, role, fixture);
      await page.goto(path + "?iz=history&verzija=" + record.segments.length);
      for (const reload of [false, true]) {
        if (reload) await page.reload();
        await expect(sheet).toBeVisible({ timeout: 20_000 });
        const text = () => sheet.locator("p[data-node-id]").evaluateAll(nodes => nodes.map(node => {
          const copy = node.cloneNode(true) as HTMLElement;
          copy.querySelectorAll("[data-atom]").forEach(atom => atom.remove());
          return copy.textContent;
        }));
        await expect.poll(text).toEqual(paragraphs);
        if (id === "technical") {
          await expect(sheet.locator('[data-atom="inlineFormula"] math')).toBeVisible();
          await expect(sheet.locator("table th, table td")).toHaveText(["Masa", "Sila", "2", "19,6", "4", "39,2"]);
        }
        const blocks = await sheet.locator("[data-node-id]").allTextContents();
        reference ??= blocks;
        expect(blocks).toEqual(reference);
      }
    }
  });
}
