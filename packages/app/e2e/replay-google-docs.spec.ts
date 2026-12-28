// Take the actual v5 segments from the student's Ctrl+V all the way to the teacher's player.
import { createHash } from "node:crypto";

import { REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { buildReplayPlayer } from "../../../src/client/replay-record/replay-player";
import { createBrowserReplayStepsV5 } from "../../../src/client/replay-record/replay-steps";
import { SCREENS } from "./a11y/screens";
import { putOnClipboard } from "./fixtures/clipboard-work";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { receiptSigner, type CommitRequest } from "./fixtures/signed-commits";
import { expect, installDefaultRoutes, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const lead = "Bilješke s terena";
const title = "Gradski   potoci";
const byline = "Ana  Horvat";
const html = `<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-00000000-7fff-0000-0000-000000000000">
<p dir="ltr"><span style="white-space:pre-wrap">${lead}</span></p>
<p dir="ltr" style="text-align:center"><span style="white-space:pre-wrap;text-decoration:underline">${title}</span></p>
<p dir="ltr" style="text-align:right"><span style="white-space:pre-wrap">${byline}</span></p></b>`;

test("teacher replay keeps a Google Docs paste's underline, alignment and repeated spaces", async ({ page, context }) => {
  test.setTimeout(120_000);
  const fake = generatedServer("puno");
  const signer = receiptSigner();
  const segments: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (/^\/api\/v1\/evidence\/commit(?:\/paste)?$/u.test(path)) {
      const json = signer.commit(request.postDataJSON() as CommitRequest, (_revision, _events, sent) => {
        for (const part of sent.segments) segments.push(Buffer.from(part, "base64").toString("utf8"));
      });
      return route.fulfill({ json });
    }
    const answer = fake.answer("student", request.method(), path, request.postData());
    if (answer === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(answer);
    const opened = JSON.parse(answer.body ?? "{}");
    delete opened.schemaVersion;
    return route.fulfill({ headers: { "ductura-underline": "v4" }, json: signer.open({
      ...opened, currentRevision: 0, headSegmentHash: null, lastSequenceTo: 0, lastSignedAt: null, workKind: "text", workSchemaVersion: 5,
      revisionZeroHash: REVISION_ZERO_V5_SHA256, documentHash: REVISION_ZERO_V5_SHA256, document: Buffer.from(REVISION_ZERO_V5_JCS).toString("base64"),
    }) });
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 45_000 });
  await skipGuide(page);
  await editor.locator("p").last().click();
  await page.keyboard.press("ControlOrMeta+End");
  await putOnClipboard(page, [lead, title, byline].join("\n"), html);
  await page.keyboard.press("ControlOrMeta+V");
  await expect(editor.locator('p[data-align="center"] u')).toHaveText(title);
  await expect(editor.locator('p[data-align="right"]')).toHaveText(byline);
  await expect.poll(() => segments.join(""), { timeout: 30_000 }).toContain(byline);
  const { documentId } = JSON.parse(segments[0]!) as { documentId: string };
  const head = { segmentHash: createHash("sha256").update(segments.at(-1)!).digest("hex"), segmentCount: segments.length };
  const record = { startDocument: REVISION_ZERO_V5_JCS, segments, head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV5());
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  const replay = await context.newPage();
  await installDefaultRoutes(replay);
  const { path } = await serveReplay(replay, "teacher", { workId: documentId, total: player.total, record });
  await replay.goto(`${path}?promjena=${player.total}`);
  const shown = replay.locator("[data-rp-window]");
  const paper = shown.getByRole("document");
  await expect(paper).toContainText(byline, { timeout: 30_000 });
  const pasted = paper.locator('[data-origin="pasted"]');
  // textContent distinguishes consecutive spaces, which toHaveText normalizes.
  const checkPaste = async () => {
    await expect.poll(() => pasted.allTextContents()).toEqual([lead, title, byline]);
    await expect(pasted.locator("u")).toHaveText(title);
    await expect(paper.locator("p").filter({ hasText: "Gradski" })).toHaveCSS("text-align", "center");
    await expect(paper.locator("p").filter({ hasText: "Horvat" })).toHaveCSS("text-align", "right");
  };
  await checkPaste();
  const slider = shown.getByLabel("Položaj u zapisu");
  await slider.press("Home");
  await expect(paper).not.toContainText(title);
  await expect(pasted).toHaveCount(0);
  await slider.press("End");
  await checkPaste();
});
