// The replay counts the text of footnotes: a pasted and a deleted footnote stand on the track as such, for the student as
// for the teacher, and the paste is named with its length. Every value is invented. SNIMKE=<folder> saves pictures.
import { mkdirSync } from "node:fs";

import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const TEXT = "Potoci su u gradu često pod zemljom.";
const NOTE = `Ogledna bilješka o koritu potoka.${" Opisuje dionicu koja je zatvorena i dionicu koja je ponovno otvorena.".repeat(4)}`;
const LENGTH = [...NOTE].length;
const at = TEXT.length + 1;
const put: V4Edit = (s) => s.tr.insert(at, s.schema.nodes.footnote!.create({ text: NOTE }));
const SHOTS = process.env.SNIMKE;

for (const role of ["student", "teacher"] as const) {
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    test(`${role}: pasted and deleted footnotes stand on the track, ${width}px`, async ({ page }, info) => {
      const built = await buildRecordV4([[
        (s) => s.tr.insertText(TEXT, 1),
        { source: "paste", edit: put },
        (s) => s.tr.insertText(" Neki se danas ponovno otvaraju.", at + 1),
        (s) => s.tr.delete(at, at + 1),
      ]]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
        record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height });
      await page.goto(path + "?promjena=2");
      await setTheme(page, "dark");
      const player = page.locator("[data-rp-window]");
      await expect(player.getByRole("document")).toContainText("Ogledna bilješka");
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${role}-${width}-dark.png` });
      }
      const tones = player.locator(".vr[data-tone]");
      await expect.poll(() => tones.evaluateAll((parts) => parts.map((part) => part.getAttribute("data-tone")))).toEqual(["type", "paste", "type", "delete"]);
      if (width === 1440) await expect(player).toContainText(`${LENGTH} znakova odjednom`);
      await axe(page, info, `reprodukcija-fusnote-${role}-${width}`);
    });
  }
}
