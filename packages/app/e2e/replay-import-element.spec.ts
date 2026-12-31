import { createHash } from "node:crypto";

import { buildRecordV4, v4Schema, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { serveReplay, type ReplayFixture } from "./fixtures/replay-annotations";
import { setTheme } from "./a11y/check";
import { expect, test } from "./fixtures/test";

// TEH-51: an imported element says so, and says when a later change is on record. Invented text only.
const SHOTS = process.env.SHOTS_DIR;
const first = "Ogledni odlomak iz datoteke koji nitko nije mijenjao.";
const second = "Drugi ogledni odlomak iz iste datoteke.";

async function record(): Promise<ReplayFixture> {
  const importId = "00000000-0000-4000-8000-0000000000c5";
  const importManifestSha256 = createHash("sha256").update(importId).digest("hex");
  const mark = [v4Schema.marks.imported!.create()];
  const built = await buildRecordV4([[{
    source: "unattributed", studioImport: { importId, importManifestSha256 },
    edit: state => state.tr
      .insert(1, v4Schema.text(first, mark))
      .insert(state.doc.content.size + first.length, v4Schema.nodes.paragraph!.create(
        { nodeId: "00000000-0000-4000-8000-0000000000d2" }, v4Schema.text(second, mark))),
  }, state => state.tr.insertText(" Dopuna.", state.doc.content.size - 1)]]);
  return { workId: V4_DOCUMENT_ID, total: 2, record: {
    startDocument: V4_START_JCS, segments: built.segments,
    head: { segmentCount: 1, segmentHash: built.hashes[0]! }, resumeDocuments: {},
  } };
}

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`imported elements are labelled one by one at ${width}, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const { path } = await serveReplay(page, "teacher", await record());
      await page.goto(path);
      await setTheme(page, theme);
      await page.getByRole("button", { name: "Reproduciraj cijeli rad" }).click();
      const sheet = page.getByRole("document");
      await expect(sheet.locator("[data-block-note]")).toHaveCount(2);
      await expect(sheet.locator("[data-block-note]", { hasText: first })).toHaveAttribute("data-block-note", "uvezeno");
      await expect(sheet.locator("[data-block-note]", { hasText: second })).toHaveAttribute("data-block-note", "uvezeno, dorađeno");
      await expect(sheet.locator("[data-block-note]").first()).toBeVisible();
      await sheet.locator("[data-block-note]").first().scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/list-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
    });
  }
}
