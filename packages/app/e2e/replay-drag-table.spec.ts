// The first segment establishes the table and both paragraphs. Everything after it comes from the real mouse drag.
import { createHash } from "node:crypto";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { tiptapToCanonicalV4 } from "../../editor-core/src/editor/interop-v4";
import { buildRecordV4, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { buildReplayPlayer } from "../../../src/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "../../../src/client/replay-record/replay-steps";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { serve } from "./fixtures/submission-server";
import { expect, installDefaultRoutes, test } from "./fixtures/test";

const rows = [["Grad", "Broj"], ["Zadar", "12"]];
const decode = (part: string) => Buffer.from(part, "base64").toString("utf8");
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

test("teacher replay follows text dragged past a table without moving its cells", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const first = await buildRecordV4([[
    (s) => s.tr.insertText("vodopad", 1),
    (s) => s.tr.insert(s.doc.content.size, [
      s.schema.nodes.table!.create({ nodeId: "10000000-0000-4000-8000-000000000002",
        header: true, stripes: false, landscape: false, rows }),
      s.schema.nodes.paragraph!.create({ nodeId: "10000000-0000-4000-8000-000000000003" }, s.schema.text("tok")),
    ]),
  ]], { documentId: DOKUMENT_T1, startsAt: ["2026-11-05T22:39:00.000Z"] });
  const start = tiptapToCanonicalV4(first.ends[0]!.toJSON());
  if (!start.ok) throw new Error("invalid starting document");
  const server = await serve(page, { headSegmentHash: first.hashes[0]!, lastSequenceTo: JSON.parse(first.segments[0]!).sequenceTo });
  server.document = Buffer.from(canonicalizeJcs(start.doc)).toString("base64");
  server.refusing = false;
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);

  // Move "vodo" from the first line to the start of the one below the table.
  const paragraphs = editor.locator(":scope > p");
  await paragraphs.first().click();
  await page.keyboard.press("ControlOrMeta+Home");
  for (let i = 0; i < 4; i += 1) await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("vodo");
  const position = (index: number, offset: number) => paragraphs.nth(index).evaluate((block, at) => {
    const range = document.createRange();
    range.setStart(document.createTreeWalker(block, NodeFilter.SHOW_TEXT).nextNode()!, at);
    const box = range.getBoundingClientRect();
    return [box.left, box.top + box.height / 2] as const;
  }, offset);
  await paragraphs.first().evaluate(block => block.scrollIntoView({ block: "center", behavior: "instant" }));
  const from = await position(0, 2);
  const to = await position(1, 0);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + 10, from[1] + 10, { steps: 3 });
  await page.mouse.move(to[0] + 1, to[1], { steps: 10 });
  await page.mouse.up();
  await expect(paragraphs).toHaveText(["pad", "vodotok"]);
  const accepted = () => server.commits.flatMap(commit => commit.segments.map(decode));
  await expect.poll(() => accepted().join(""), { timeout: 30_000 }).toContain('"source":"drop"');

  const sent = accepted();
  expect(sent.join("")).not.toContain("Zadar");
  const last = sent.at(-1)!;
  expect(JSON.parse(last).finalDocumentHash).toBe(hash(decode(server.document)));
  const segments = [...first.segments, ...sent];
  const head = { segmentHash: hash(last), segmentCount: segments.length };
  const record = { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  const changes = player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
  expect(changes.some(change => change.source === "drop")).toBe(true);
  const before = changes.filter(change => change.segment === 0).at(-1)!.index;

  const replay = await context.newPage();
  await installDefaultRoutes(replay);
  const { path } = await serveReplay(replay, "teacher", { workId: DOKUMENT_T1, total: player.total, record });
  await replay.goto(`${path}?promjena=${before}`);
  const shown = replay.locator("[data-rp-window]");
  const paper = shown.getByRole("document");
  await expect(paper).toBeVisible({ timeout: 30_000 });
  // A deletion can be shown struck through. Read only the text present at this step.
  const words = () => paper.locator("p[data-node-id]").evaluateAll(blocks =>
    blocks.map(block => [...block.querySelectorAll("[data-replay-text]")].map(part => part.textContent).join("")));
  const cells = paper.locator("table th, table td");
  await expect.poll(words).toEqual(["vodopad", "tok"]);
  await expect(cells).toHaveText(rows.flat());
  await shown.getByLabel("Položaj u zapisu").press("End");
  await expect.poll(words).toEqual(["pad", "vodotok"]);
  await expect(cells).toHaveText(rows.flat());
});
