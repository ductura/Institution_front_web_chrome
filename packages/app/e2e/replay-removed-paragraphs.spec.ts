import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, V4_SECOND_NODE_ID } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  for (const width of [360, 1440]) {
    test(`${role} reads the complete removed paragraph and opens its step at ${width}px`, async ({ page }) => {
      const original = "Ogledni odlomak ".repeat(20) + "završetak.";
      const { segments, head } = await buildRecordV4([[
        s => s.tr.insertText("Ostaje u radu.", 1),
        s => s.tr.insert(s.doc.content.size, s.schema.nodes.paragraph!.create(
          { nodeId: V4_SECOND_NODE_ID }, s.schema.text(original))),
        s => s.tr.delete(s.doc.firstChild!.nodeSize, s.doc.content.size),
      ]]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
        record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const panel = page.locator("[data-session-panel]");
      await panel.getByRole("tab", { name: /Izbrisano/ }).click();
      await panel.getByText("Uklonjeni odlomci", { exact: true }).click();
      await expect(panel.getByText(original, { exact: true })).toBeVisible();
      await expect(panel.getByRole("listitem").filter({ hasText: original })).toContainText("Vrsta dokaza: opaženo.");
      await panel.getByRole("button", { name: "Prikaži promjenu 4 u reprodukciji" }).click();
      await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue("4");
    });
  }
}
