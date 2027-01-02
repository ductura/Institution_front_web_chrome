// R-12: a paragraph the work no longer has comes back from "Povijest rada" to the end of the text. The record then says
// that it was put back and from which version (R-205), never that it was typed or pasted, for the student and for the teacher.
// Segments are the editor's own; every text here is invented.
import { createHash } from "node:crypto";

import { REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { tiptapToCanonicalV5 } from "../../editor-core/src/editor/interop-v4";
import { buildReplayPlayer } from "../../../src/client/replay-record/replay-player";
import { createBrowserReplayStepsV5 } from "../../../src/client/replay-record/replay-steps";
import { axe, hiddenFocus, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { receiptSigner, type CommitRequest } from "./fixtures/signed-commits";
import { expect, installDefaultRoutes, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const KEPT = "Ogledni uvod ostaje u radu.";
const LOST = "Ogledni odlomak koji se vraća na kraj rada.";
const WITH_NOTE = "Ogledni odlomak s bilješkom.";

type Segment = { documentId: string; events: { source: string }[] };

for (const { width, height } of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`a lost paragraph comes back, can be undone and is replayed as put back from its version, ${width} px`, async ({ page, context }, info) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    const signer = receiptSigner();
    const segments: string[] = [];
    const restores: string[] = [];
    const paragraphs: { fromRevision: number; revision: number; blockId: string }[] = [];
    let earlier = { revision: 0, document: "" };
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (/^\/api\/v1\/evidence\/commit(?:\/paste)?$/u.test(path)) {
        return route.fulfill({ json: signer.commit(request.postDataJSON() as CommitRequest, (_revision, _events, sent) => {
          for (const part of sent.segments) segments.push(Buffer.from(part, "base64").toString("utf8"));
        }) });
      }
      if (path.endsWith("/restores")) restores.push(path);
      if (path.endsWith("/paragraph-restores") && request.method() === "POST") {
        const body = request.postDataJSON() as (typeof paragraphs)[number];
        paragraphs.push(body);
        return route.fulfill({ json: { outcome: "recorded", revision: body.revision } });
      }
      if (request.method() === "GET" && /\/versions(-v2)?$/u.test(path)) {
        return route.fulfill({ json: { nextBeforeRevision: null, versions: [
          { kind: "checkpoint", revision: earlier.revision, savedMinute: "2026-11-02T10:00:00.000Z", name: "Prije kraćenja" },
          { kind: "checkpoint", revision: segments.length, savedMinute: "2026-11-03T10:00:00.000Z" },
        ] } });
      }
      if (request.method() === "GET" && /\/versions\/\d+$/u.test(path)) return route.fulfill({ json: earlier });
      const answer = fake.answer("student", request.method(), path, request.postData());
      if (answer === "hang") return;
      if (path.endsWith("/origin-segments") && request.method() === "GET") {
        return route.fulfill({ json: { ...JSON.parse(answer.body ?? "{}"), revision: null, segments: [] } });
      }
      if (path !== "/api/v1/evidence/open") return route.fulfill(answer);
      const opened = JSON.parse(answer.body ?? "{}");
      delete opened.schemaVersion;
      return route.fulfill({ headers: { "ductura-underline": "v4" }, json: signer.open({
        ...opened, currentRevision: 0, headSegmentHash: null, lastSequenceTo: 0, lastSignedAt: null, workKind: "text", workSchemaVersion: 5,
        revisionZeroHash: REVISION_ZERO_V5_SHA256, documentHash: REVISION_ZERO_V5_SHA256, document: Buffer.from(REVISION_ZERO_V5_JCS).toString("base64"),
      }) });
    });
    const play = async (sent: readonly string[]) => {
      const head = { segmentHash: createHash("sha256").update(sent.at(-1)!).digest("hex"), segmentCount: sent.length };
      const record = { startDocument: REVISION_ZERO_V5_JCS, segments: [...sent], head, resumeDocuments: {} };
      const player = await buildReplayPlayer(record, createBrowserReplayStepsV5());
      if (!player.ok) throw new Error(player.reason);
      expect(player.end).toBe("complete");
      return { record, player };
    };
    /** The text after everything sent so far, in the editor's own form. */
    const sentText = async () => {
      if (segments.length === 0) return "";
      const { player } = await play(segments);
      return JSON.stringify(player.documentAt(player.total));
    };

    await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 45_000 });
    await skipGuide(page);
    await editor.locator("p").last().click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(KEPT);
    await page.keyboard.press("Enter");
    await page.keyboard.type(LOST);
    await expect.poll(sentText, { timeout: 30_000 }).toContain(LOST);
    const before = await play(segments);
    const written = tiptapToCanonicalV5(before.player.documentAt(before.player.total) as never);
    if (!written.ok) throw new Error("the text before the cut is not canonical");
    // The earlier version also had a paragraph with a footnote, which cannot come back alone.
    earlier = { revision: segments.length, document: JSON.stringify({ ...written.doc, nodes: [...written.doc.nodes, {
      type: "paragraph", id: "cccccccc-cccc-4ccc-8ccc-000000000009",
      children: [{ type: "text", text: WITH_NOTE, marks: [] }, { type: "footnote", text: "Ogledna bilješka." }],
    }] }) };

    await page.keyboard.press("Shift+Home");
    for (let i = 0; i < 4 && (await editor.textContent())!.includes("Ogledni odlomak"); i++) {
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Shift+Home");
    }
    await page.keyboard.press("Backspace");
    await expect(editor).not.toContainText("Ogledni odlomak");
    await expect.poll(sentText, { timeout: 30_000 }).not.toContain("Ogledni odlomak");
    const cut = segments.length;

    const row = page.locator('[data-rail-open="history"]');
    if (!(await row.isVisible())) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    await row.click();
    const dialog = page.getByRole("dialog").filter({ has: page.locator("[data-work-history]") });
    await dialog.getByRole("button", { name: /^Prije kraćenja/ }).click();
    await dialog.getByText("Odlomci kojih više nema u radu (2)").click();
    const noted = dialog.getByRole("listitem").filter({ hasText: WITH_NOTE });
    await expect(noted).toContainText("Vraća se samo s cijelom verzijom.");
    await expect(noted.getByRole("button")).toHaveCount(0);
    await settle(page);
    await axe(page, info, `restore-paragraph-${width}`);
    expect(await hiddenFocus(page)).toEqual([]);
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);

    await dialog.getByRole("listitem").filter({ hasText: LOST }).getByRole("button", { name: "Vrati odlomak" }).click();
    await expect(dialog.getByText("Odlomak je vraćen na kraj rada.")).toBeVisible();
    await expect(editor.locator("p").filter({ hasText: /\S/u }).last()).toHaveText(LOST);
    await expect.poll(sentText, { timeout: 30_000 }).toContain(LOST);
    const returned = segments.slice(cut).flatMap((text) => (JSON.parse(text) as Segment).events.map((event) => event.source));
    expect(returned).toEqual(["unattributed"]);
    // One paragraph is recorded by its own route, after the receipt of the segment that put it back.
    expect(restores).toEqual([]);
    await expect.poll(() => paragraphs.length, { timeout: 30_000 }).toBe(1);
    const [{ blockId, ...mark }] = paragraphs as [(typeof paragraphs)[number]];
    expect(mark).toEqual({ fromRevision: earlier.revision, revision: segments.length });
    const recorded = await play(segments);

    // Ctrl+Z takes back exactly the return.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+Z");
    await expect(editor).not.toContainText(LOST);
    await expect(editor).toContainText(KEPT);

    const { documentId } = JSON.parse(recorded.record.segments[0]!) as Segment;
    for (const role of ["student", "teacher"] as const) {
      const replay = await context.newPage();
      await replay.setViewportSize({ width, height });
      await installDefaultRoutes(replay);
      const { total } = recorded.player;
      const { path } = await serveReplay(replay, role, { workId: documentId, total, record: { ...recorded.record, paragraphRestores: {
        [recorded.record.head.segmentHash]: { revision: mark.revision, restoredFromRevision: mark.fromRevision, blockId },
      } } });
      await replay.goto(`${path}?promjena=${total}`);
      const shown = replay.locator("[data-rp-window]");
      await expect(shown.getByRole("document")).toContainText(LOST, { timeout: 30_000 });
      // The window joins related steps, so its last change has a number of its own.
      const step = shown.getByRole("status").filter({ hasText: /Promjena (\d+) od \1,/u });
      await expect(step).toContainText(`izvor ove promjene: Vraćen odlomak iz verzije ${mark.fromRevision}`);
      await expect(step).not.toContainText(/upisano|zalijepljeno/iu);
      await expect(shown.getByRole("button", { name: new RegExp(`^Vraćen odlomak iz verzije ${mark.fromRevision} Zaključak, odlomak 2\\b`, "u") }).first()).toBeAttached();
      await replay.close();
    }
  });
}
