import { installJournalFixture } from "./fixtures/journal";
// OPORAVAK-SLANJA + OS-2. Use the actual submitted commit as the teacher's
// replay, without manufacturing a second, matching history. All text is invented.
import { createHash } from "node:crypto";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { tiptapToCanonicalV4 } from "../../editor-core/src/editor/interop-v4";
import { buildRecordV4, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { buildReplayPlayer } from "../../../src/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "../../../src/client/replay-record/replay-steps";
import { SUBMIT_DIALOG_EVENT } from "../../../src/components/editor/commands/submit-dialog-event";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { T1 } from "../test-fakes/viz-scenariji";
import { LINES, putOnClipboard, WORD_HTML } from "./fixtures/clipboard-work";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { serve } from "./fixtures/submission-server";
import { expect, installDefaultRoutes, test } from "./fixtures/test";

const draft = "Neposlana usporedba gradova";
const footnote = "Podatak iz ogledne bilješke";
const cell = "Ogledni grad";
const decode = (value: string) => Buffer.from(value, "base64").toString("utf8");

test("teacher replay follows the submitted recovery, including its table, footnote and missing steps", async ({ page, context }) => {
  test.setTimeout(120_000);
  // The committed version has a real first segment so that both the receipt
  // and the replay can check the predecessor of the recovered text.
  const steps = createBrowserReplayStepsV4();
  const first = await buildRecordV4([[
    (s) => s.tr.insertText("Uvod", 1),
    (s) => s.tr.insert(5, s.schema.nodes.footnote!.create({ text: footnote })),
    (s) => s.tr.insert(s.doc.content.size, [
      s.schema.nodes.table!.create({ nodeId: "10000000-0000-4000-8000-000000000002",
        header: true, stripes: false, landscape: false, rows: [["Grad", "Broj"], [cell, "12"]] }),
      s.schema.nodes.paragraph!.create({ nodeId: "10000000-0000-4000-8000-000000000003" }, s.schema.text("Kraj")),
    ]),
  ]], { documentId: DOKUMENT_T1, startsAt: ["2026-11-05T22:39:00.000Z"] });
  const candidate = tiptapToCanonicalV4(first.ends[0]!.toJSON());
  if (!candidate.ok) throw new Error("invalid starting document");
  const startDocument = canonicalizeJcs(candidate.doc);
  const server = await serve(page, { headSegmentHash: first.hashes[0]!, lastSequenceTo: JSON.parse(first.segments[0]!).sequenceTo });
  server.document = Buffer.from(startDocument).toString("base64");
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await putOnClipboard(page, LINES.join("\n"), WORD_HTML);
  const chip = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  await context.setOffline(true);
  await expect(chip).toContainText("Izvan mreže");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(`. ${draft}`);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(editor).toContainText(LINES[1]);
  await expect(chip).toContainText(/čeka vezu: \d+ izmjen/, { timeout: 15_000 });
  expect(server.refused).toBe(0);
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: "Odluči o razlici" })).toBeVisible({ timeout: 20_000 });
  expect(decode(server.document)).toBe(startDocument);
  const base = server.revision;
  // A second device has no access to the first device's journal.
  const second = await context.browser()!.newContext({ baseURL: test.info().project.use.baseURL });
  try {
    await installJournalFixture(second);
    const other = await second.newPage();
    await server.attach(other);
    await other.goto(page.url());
    const remote = other.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(remote).toContainText("Kraj", { timeout: 20_000 });
    await expect(remote).not.toContainText(draft);
    await expect(remote).not.toContainText(LINES[1]);
  } finally { await second.close(); }
  await page.reload();
  await expect(editor).toContainText(draft, { timeout: 20_000 });
  await expect(editor).toContainText(LINES[1]);
  await page.evaluate((name) => document.dispatchEvent(new CustomEvent(name, { cancelable: true })), SUBMIT_DIALOG_EVENT);
  await page.getByRole("dialog", { name: "Predaj rad" }).getByRole("button", { name: "Potvrdi predaju" }).click();
  const keep = page.getByRole("button", { name: /^Zadrži moj tekst i predaj ga/ });
  await expect(keep).toBeVisible();
  server.refusing = false;
  await keep.click();
  const confirmation = page.getByRole("dialog", { name: "Predati rad?" });
  await expect(confirmation).toBeVisible({ timeout: 30_000 });
  expect(server.submitted).toEqual([]);
  await confirmation.getByRole("button", { name: "Predaj rad" }).click();
  await expect.poll(() => server.submitted).toEqual([base + 1]);

  expect(server.commits).toHaveLength(1);
  const sent = server.commits[0]!;
  expect(sent).toMatchObject({ baseRevision: base, stepsNotReceived: true });
  expect(sent.segments).toHaveLength(1);
  const recovered = decode(sent.segments[0]!);
  const { documentId, finalDocumentHash } = JSON.parse(recovered);
  expect(documentId).toBe(DOKUMENT_T1);
  expect(finalDocumentHash).toBe(createHash("sha256").update(decode(sent.document)).digest("hex"));
  const segmentHash = createHash("sha256").update(recovered).digest("hex");
  expect(server.head.headSegmentHash).toBe(segmentHash);
  const record = { startDocument: V4_START_JCS, segments: [...first.segments, recovered], head: { segmentHash, segmentCount: 2 }, resumeDocuments: {},
    stepsNotReceived: { [segmentHash]: { statedBy: "client" as const } } };
  const player = await buildReplayPlayer(record, steps);
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  const replay = await context.newPage();
  await installDefaultRoutes(replay);
  const { path } = await serveReplay(replay, "teacher", { workId: documentId, total: player.total, record }, "valid", server.submitted);
  await replay.goto(`${path}?promjena=${player.total}`);
  const shown = replay.locator("[data-rp-window]");
  await expect(shown.locator("[data-submitted]")).toHaveCount(1, { timeout: 20_000 });
  for (const text of [draft, cell, footnote, ...LINES]) await expect(shown.getByRole("document")).toContainText(text, { timeout: 20_000 });
  // Only the first change of the recovery has the declaration. A recovery
  // with several changes should not repeat it at each one.
  const markers = player.entries.flatMap(entry => entry.entry === "change" && entry.change.stepsNotReceived ? [entry.change.index] : []);
  expect(markers).toHaveLength(1);
  const marker = markers[0]!;
  await replay.goto(`${path}?promjena=${marker}`);
  const notice = shown.locator("[data-replay-steps-not-received]");
  await expect(notice).toContainText("Uzrok nepoznat.");
  await shown.getByLabel("Položaj u zapisu").press("ArrowLeft");
  await expect(notice).toHaveCount(0);
});
