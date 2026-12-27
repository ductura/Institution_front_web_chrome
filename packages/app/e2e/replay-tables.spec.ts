// The replay counts the text of table cells: a paste into a cell and a deleted table stand on the track as such, for the
// student as for the teacher, and the paste is named with its length. Every value is invented. SNIMKE=<folder> saves pictures.
import { mkdirSync } from "node:fs";

import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const TEXT = "Potoci su u gradu često pod zemljom.";
const PASTED = `Ogledni opis korita.${" Dionica je zatvorena, a zatim ponovno otvorena.".repeat(5)}`;
const LENGTH = [...PASTED].length;
const table = (first: string, second: string): V4Edit => (s) => {
  const end = s.doc.content.size;
  const old = s.doc.lastChild!.type.name === "table" ? s.doc.lastChild!.nodeSize : 0;
  return s.tr.replaceWith(end - old, end, s.schema.nodes.table!.create({ header: true, stripes: false, landscape: false,
    nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", rows: [["Potok", "Opis"], [first, second]] }));
};
const drop: V4Edit = (s) => s.tr.delete(s.doc.content.size - 1, s.doc.content.size);
const SHOTS = process.env.SNIMKE;

for (const role of ["student", "teacher"] as const) {
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    test(`${role}: text pasted into a cell and a deleted table stand on the track, ${width}px`, async ({ page }, info) => {
      const built = await buildRecordV4([[
        (s) => s.tr.insertText(TEXT, 1),
        table("", ""),
        table("Medveščak", ""),
        { source: "paste", edit: table("Medveščak", PASTED) },
        drop,
      ]]);
      // A table is put in and then named, so the five events are six steps.
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 6,
        record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height });
      await page.goto(path + "?promjena=5");
      await setTheme(page, "dark");
      const player = page.locator("[data-rp-window]");
      await expect(player.getByRole("document")).toContainText("Ogledni opis korita.");
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${role}-${width}-dark.png` });
      }
      // The paragraph, the table with its heading cells, the typed cell, the paste and the deletion.
      const tones = player.locator(".vr[data-tone]");
      await expect.poll(() => tones.evaluateAll((parts) => parts.map((part) => part.getAttribute("data-tone")))).toEqual(["type", "type", "type", "paste", "delete"]);
      if (width === 1440) await expect(player).toContainText(`${LENGTH} znakova odjednom`);
      await axe(page, info, `reprodukcija-tablice-${role}-${width}`);
    });
  }
}
