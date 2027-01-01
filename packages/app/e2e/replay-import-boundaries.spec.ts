import { createHash } from "node:crypto";
import type { Locator } from "@playwright/test";

import { buildRecordV4, v4Schema, v4Start, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { changeOf, EvidenceRecorder } from "../../editor-core/src/editor/capture";
import { tiptapToCanonicalV4 } from "../../editor-core/src/editor/interop-v4";
import { EditorState } from "../../editor-core/src/editor/replay-state.fixture";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { serveReplay, type ReplayFixture } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const imported = "Ogledni sadržaj iz datoteke.";
const checkpoint = "Provjereni nastavak.";
const unknown = "Dodatak nepoznatog izvora.";
const label = "Vrsta dokaza: uvezeno. U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

// R-61: the recorder supplies the import event from a binding. The next segment
// keeps the predecessor hash but starts from a different document in the same paragraph.
async function interrupted(resume: boolean): Promise<ReplayFixture> {
  const importId = "00000000-0000-4000-8000-0000000000c5";
  const importManifestSha256 = digest(JSON.stringify({ importId, fileFormat: "docx", text: imported }));
  const first = await buildRecordV4([[{
    source: "unattributed", studioImport: { importId, importManifestSha256 },
    edit: state => state.tr.insert(1, v4Schema.text(imported, [v4Schema.marks.imported!.create()])),
  }]]);
  const start = EditorState.create({ schema: v4Schema, doc: v4Start });
  const restored = start.apply(start.tr.insertText(checkpoint, 1));
  const canonical = tiptapToCanonicalV4(restored.doc.toJSON());
  if (!canonical.ok) throw new Error("Invalid checkpoint");
  const document = canonicalizeJcs(canonical.doc);
  const recorder = new EvidenceRecorder(undefined, 4);
  const edit = restored.tr.insertText(" " + unknown, checkpoint.length + 1);
  recorder.record(changeOf([edit], "unattributed", Date.parse("2026-12-09T11:00:00.000Z")));
  recorder.close();
  const next = await recorder.takeSegment({
    documentId: V4_DOCUMENT_ID, sessionId: "nastavak", segmentId: "drugi",
    evidenceProfileId: "standard-v1", sequenceFrom: 2, predecessorSegmentHash: first.hashes[0]!,
  });
  if (!next) throw new Error("Missing second segment");
  const second = new TextDecoder().decode(next.bytes);
  expect(next.segment.initialDocumentHash).toBe(digest(document));
  expect(JSON.parse(first.segments[0]!).events).toMatchObject([{ source: "import", importId, importManifestSha256 }]);
  expect(next.segment.events).toMatchObject([{ source: "unattributed" }]);
  return { workId: V4_DOCUMENT_ID, total: 2, record: {
    startDocument: V4_START_JCS, segments: [...first.segments, second],
    head: { segmentCount: 2, segmentHash: digest(second) },
    resumeDocuments: resume ? { [digest(document)]: document } : {},
  } };
}

async function checkRows(rows: Locator, resume: boolean) {
  await expect(rows).toHaveCount(resume ? 3 : 2);
  await expect(rows.first()).toContainText(imported);
  await expect(rows.first()).toContainText(label);
  const gap = rows.nth(1);
  await expect(gap).toContainText(resume ? "Između promjene 1 i promjene 2 nema zapisa." : "Nakon promjene 1 zapis je prekinut.");
  await expect(gap).toContainText(resume ? "Reprodukcija se nastavlja od provjerenog teksta" : "Ostatak zapisa se ne reproducira");
  await expect(rows.filter({ hasText: "Vrsta dokaza" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "prije uvoza" })).toHaveCount(1);
  await expect(rows.filter({ hasText: checkpoint })).toHaveCount(0);
  await expect(rows.filter({ hasText: unknown })).toHaveCount(resume ? 1 : 0);
  if (resume) await expect(rows.last()).toContainText(unknown);
}

for (const role of ["student", "teacher"] as const) {
  for (const resume of [true, false]) {
    test(role + " keeps the import label before a " + (resume ? "resumed" : "terminal") + " gap on screen and paper", async ({ page }) => {
      const { path } = await serveReplay(page, role, await interrupted(resume));
      await page.goto(path);
      const story = page.locator("details[data-replay-story]");
      await story.locator("summary").first().click();
      const day = story.locator("details").filter({ hasText: /9\. 12\. 2026\./ });
      // The only day of a work is open from the start.
      await expect(day).toHaveAttribute("open", "");
      await page.evaluate(() => { window.print = () => { document.body.dataset.printed = "yes"; }; });
      for (const prose of [false, true]) {
        if (prose) await story.getByRole("checkbox", { name: "Čitaj i ispiši kao tekst bez tablice" }).check();
        await checkRows(day.locator(prose ? "p" : "tbody tr"), resume);
        await story.getByRole("button", { name: "Ispiši", exact: true }).click();
        await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
        await page.emulateMedia({ media: "print" });
        const paper = page.locator("[data-story-paper]");
        await expect(paper).toBeVisible();
        await checkRows(paper.locator(prose ? ":scope > section p" : "tbody tr"), resume);
        await page.emulateMedia({ media: "screen" });
        await page.evaluate(() => {
          delete document.body.dataset.printed;
          window.dispatchEvent(new Event("afterprint"));
        });
        await expect(paper).toHaveCount(0);
      }

      await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
      const view = page.locator("[data-explore]");
      await view.getByText("Pet pitanja o ovoj promjeni", { exact: true }).click();
      const how = view.locator("dl > div").filter({ hasText: "Kako" }).locator("dd");
      await expect(how).toContainText(label);
      await page.locator("#rp-details > details > summary").click();
      const history = page.locator('ol[aria-labelledby="replay-history"] > li');
      await expect(history.filter({ hasText: imported })).toContainText("Podrijetlo uvezeno");
      if (resume) {
        await view.getByRole("combobox", { name: "Filtriraj po sesiji" }).selectOption("2");
        await expect(how).toHaveText("Izvor nije opažen.Razina dokaza nije zabilježena.");
        await expect(history).toHaveCount(4);
        await expect(history.first()).toContainText(unknown);
        await expect(history.first()).toContainText("Podrijetlo izvor nije opažen");
        await expect(history.nth(1)).toContainText("Iz provjerenog nastavka");
        await expect(history.nth(1)).toContainText(checkpoint);
        await expect(history.nth(1)).toContainText("Podrijetlo nije opaženo");
        await expect(history.nth(2)).toContainText("nema zapisa");
      } else {
        await expect(history).toHaveCount(2);
        await expect(history.first()).toContainText("zapis je prekinut");
        await expect(page.locator("#rp-details")).not.toContainText(unknown);
      }
      await expect(history.filter({ hasText: "uvezeno" })).toHaveCount(1);
    });
  }
}
