// R-51: "Spremanje" says when the server last confirmed the work: the open answer's minute, then the minute of the
// receipt that arrives here, also without a network and after a reload. Invented assignment, invented server.
import { createHash } from "node:crypto";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { generatedDefaults } from "./fixtures/contract-api";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";
import { signedCommits } from "./fixtures/signed-commits";
import { expect, test, type Page } from "./fixtures/test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** The invented server signs every commit and answers the next evidence/open with what it took. */
async function serve(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "b".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f", name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o mjesnim knjižnicama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  const manuscript = structuredClone(FIXTURE_V4);
  for (const node of manuscript.nodes) {
    if (node.type !== "image") continue;
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
  const bytes = Buffer.from(canonicalizeJcs(manuscript));
  const { schemaVersion: _, ...body } = JSON.parse(String(generatedDefaults().operation("POST", "/api/v1/evidence/open")!.answer!.body)) as Record<string, unknown>;
  const opened: Record<string, unknown> = { ...body, currentRevision: 1, headSegmentHash: "1".repeat(64), lastSequenceTo: 2, lastSignedAt: "2026-11-15T09:00:00.000Z",
    workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, documentHash: sha256(bytes), document: bytes.toString("base64") };
  let sent: { document: string; clientTransactionId: string } | null = null;
  page.on("request", (request) => { if (request.url().includes("/api/v1/evidence/commit")) sent = request.postDataJSON(); });
  await signedCommits(page, opened, (revision, events) => {
    Object.assign(opened, { currentRevision: revision, headSegmentHash: sent!.clientTransactionId.replace(/^seg-/u, ""), lastSequenceTo: events.at(-1)!.sequence,
      lastSignedAt: "2026-11-15T10:00:00.000Z", document: sent!.document, documentHash: sha256(Buffer.from(sent!.document, "base64")) });
  });
}

async function open(page: Page) {
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return editor;
}

for (const width of [1440, 390]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, timezoneId: "Europe/Zagreb", locale: "hr-HR" });
    test("the last confirmation is said, stays without a network and after a reload", async ({ page, context }) => {
      await serve(page);
      await page.goto(PATH);
      const editor = await open(page);
      await skipGuide(page);
      const save = page.locator("header[data-one-bar]").getByRole("button", { name: /^Stanje spremanja:/ });
      const saving = page.getByRole("dialog", { name: "Spremanje", exact: true });
      const says = async (...texts: string[]) => {
        // By keyboard: the state is a button, Enter opens it and Escape gives the focus back.
        await save.focus();
        await page.keyboard.press("Enter");
        for (const text of texts) await expect(saving).toContainText(text);
        const box = (await saving.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await page.keyboard.press("Escape");
        await expect(saving).toBeHidden();
        await expect(save).toBeFocused();
      };
      await says("Zadnja potvrda poslužitelja: 15. studenoga 2026. u 10:00.");

      await editor.locator(":scope > p").last().click();
      await page.keyboard.press("Control+End");
      await page.keyboard.type(" Ogledna dopuna.");
      await expect(save).toHaveAccessibleName(/Spremljeno na poslužitelju/, { timeout: 20_000 });
      await says("Na poslužitelju", "Zadnja potvrda poslužitelja: 15. studenoga 2026. u 11:00.");

      await context.setOffline(true);
      await editor.locator(":scope > p").last().click();
      await page.keyboard.type(" Bez veze.");
      await expect(save).toHaveAccessibleName(/čeka vezu/, { timeout: 15_000 });
      await says("Bez mreže", "Zadnja potvrda poslužitelja: 15. studenoga 2026. u 11:00.");
      await context.setOffline(false);
      await expect(save).toHaveAccessibleName(/Spremljeno na poslužitelju/, { timeout: 20_000 });

      await page.reload();
      await expect(await open(page)).toContainText("Bez veze.");
      await says("Zadnja potvrda poslužitelja: 15. studenoga 2026. u 11:00.");
    });
  });
}
