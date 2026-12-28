// The replay counts the text of table cells: a paste into a cell and a deleted table stand on the track as such, for the
// student as for the teacher, and the paste is named with its length. Every value is invented. SNIMKE=<folder> saves pictures.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";

import { buildReplayPlayer } from "../../../src/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "../../../src/client/replay-record/replay-steps";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { signedCommits } from "./fixtures/signed-commits";
import { pressBarItem } from "./fixtures/table-bar";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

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

test("a row moved and rows sorted from the table's own menu stand in the replay as a change of look", async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // An empty work, whose record is the one the editor itself sends.
  const fake = generatedServer("puno");
  const segments: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const response = fake.answer("student", route.request().method(), new URL(route.request().url()).pathname, route.request().postData());
    return response === "hang" ? undefined : route.fulfill(response);
  });
  const answer = fake.answer("student", "POST", "/api/v1/evidence/open", "{}");
  if (answer === "hang") throw new Error("The invented server does not open the work");
  const { schemaVersion: _, ...opened } = JSON.parse(answer.body ?? "{}") as Record<string, unknown>;
  await signedCommits(page, { ...opened, currentRevision: 0, headSegmentHash: null, lastSequenceTo: 0, lastSignedAt: null, workKind: "text", workSchemaVersion: 4,
    revisionZeroHash: REVISION_ZERO_V4_SHA256, documentHash: REVISION_ZERO_V4_SHA256, document: Buffer.from(V4_START_JCS).toString("base64") }, () => undefined);
  page.on("request", (request) => {
    if (!/\/evidence\/commit(\/paste)?$/u.test(request.url())) return;
    for (const sent of (request.postDataJSON() as { segments: string[] }).segments) {
      const text = Buffer.from(sent, "base64").toString("utf8");
      if (!segments.includes(text)) segments.push(text);
    }
  });
  await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.locator("p").first().click();
  await page.keyboard.type("Potoci u gradu.");
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Tablica\b/u }).click();
  await page.getByRole("dialog", { name: "Tablica", exact: true }).locator('[data-square="4,2"]').click();
  // The first cell takes the focus a moment after the table is there.
  await expect(editor.locator('[data-atom="table"] [data-row="0"][data-col="0"]')).toBeFocused();
  const rows = () => editor.locator('[data-atom="table"] tr').evaluateAll((all) => all.map((row) => row.textContent));
  for (const [n, text] of ["Grad", "Broj", "Split", "tri", "Pula", "sedam", "Zadar", "devet"].entries()) {
    if (n) await page.keyboard.press("Tab");
    await page.keyboard.type(text);
  }
  await expect.poll(rows).toEqual(["GradBroj", "Splittri", "Pulasedam", "Zadardevet"]);
  await editor.locator('[data-atom="table"] [data-row="1"][data-col="0"]').click();
  await pressBarItem(page, "Redak", "Pomakni redak dolje");
  await expect.poll(rows).toEqual(["GradBroj", "Pulasedam", "Splittri", "Zadardevet"]);
  await pressBarItem(page, "Stupac", "Poredaj retke silazno");
  await expect.poll(rows).toEqual(["GradBroj", "Zadardevet", "Splittri", "Pulasedam"]);
  await expect.poll(() => segments.at(-1) ?? "", { timeout: 30_000 }).toContain('[["Grad","Broj"],["Zadar","devet"],["Split","tri"],["Pula","sedam"]]');

  const { documentId } = JSON.parse(segments[0]!) as { documentId: string };
  const head = { segmentHash: createHash("sha256").update(segments.at(-1)!).digest("hex"), segmentCount: segments.length };
  const record = { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  const replay = await context.newPage();
  await replay.setViewportSize({ width: 1440, height: 900 });
  const { path } = await serveReplay(replay, "teacher", { workId: documentId, total: player.total, record });
  await replay.goto(`${path}?promjena=${player.total}`);
  const shown = replay.locator("[data-rp-window]");
  await expect(shown.getByRole("document")).toContainText("Zadar", { timeout: 20_000 });
  // The last two changes are the move and the sorting; before them the last cell was typed.
  const slider = shown.getByLabel("Položaj u zapisu");
  const last = Number(await slider.getAttribute("max"));
  for (const [back, look] of ["format", "format", "type"].entries()) {
    if (back > 0) await slider.press("ArrowLeft");
    await expect(slider).toHaveValue(String(last - back));
    await expect(shown).toHaveAttribute("data-look", look);
  }
});
