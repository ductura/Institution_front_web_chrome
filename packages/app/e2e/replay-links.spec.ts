import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, V4_SECOND_NODE_ID } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  for (const width of [360, 1440]) {
    test(`${role} follows a reference to a heading and back at the same replay step, ${width}px`, async ({ page }) => {
      const { segments, head } = await buildRecordV4([[
        s => s.tr.insertText("Vidi poglavlje ", 1),
        s => s.tr.insert(s.doc.content.size, s.schema.nodes.heading!.create(
          { level: 1, nodeId: V4_SECOND_NODE_ID }, s.schema.text("Ogledni rezultati"))),
        s => s.tr.insert(s.doc.firstChild!.nodeSize - 1, s.schema.nodes.crossReference!.create({ targetId: V4_SECOND_NODE_ID })),
      ]]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
        record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await page.goto(path + "?promjena=4");
      const player = page.locator("[data-rp-window]");
      const slider = player.getByLabel("Položaj u zapisu");
      await expect(slider).toHaveValue("4");
      await player.locator("[data-open-paragraph]").first().click();
      const dialog = player.locator("#rp-paragraph");
      const outgoing = dialog.getByRole("heading", { name: "Kamo se upućuje odavde" });
      await expect(outgoing).toBeVisible();
      await dialog.getByRole("button", { name: /Redni broj bloka u radu: 2.*Ogledni rezultati/ }).click();
      await expect(dialog.getByRole("heading", { name: "Odakle se upućuje ovamo" })).toBeVisible();
      await dialog.getByRole("button", { name: /Redni broj bloka u radu: 1.*Vidi poglavlje/ }).click();
      await expect(outgoing).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(slider).toHaveValue("4");
    });
  }
}
