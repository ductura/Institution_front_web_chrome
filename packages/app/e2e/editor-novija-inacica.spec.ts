// A work a newer page wrote with a field this page does not know: the sheet says to refresh, not that the device cannot save.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { messagesHr } from "../../../src/lib/i18n/messages.hr";
import { SCREENS } from "./a11y/screens";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.SNIMKE ? "../../docs/snimke/ED-NOVIJA-INACICA" : undefined;

for (const [width, height] of [[1440, 900], [390, 844]] as const) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height }, ...(SHOTS ? { deviceScaleFactor: 2 } : {}) });
  test(`an unknown field says to refresh the page at ${width}px`, async ({ page }) => {
    const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
      { type: "paragraph", id: "00000000-0000-4000-8000-000000000001", kasnijePolje: true,
        children: [{ type: "text", text: "Ogledni tekst.", marks: [] }] },
    ] });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const req = route.request(), path = new URL(req.url()).pathname;
      const response = fake.answer("student", req.method(), path, req.postData());
      if (response === "hang") return;
      if (path !== "/api/v1/evidence/open") return route.fulfill(response);
      const opened = JSON.parse(response.body ?? "{}");
      delete opened.schemaVersion;
      return route.fulfill({ json: { ...opened, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
        currentRevision: 1, lastSequenceTo: 1, headSegmentHash: "b".repeat(64),
        documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64") } });
    });
    await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
    const note = page.getByText(messagesHr.workspace.openFailure.reload).first();
    await expect(note).toBeVisible();
    await expect(page.getByText(messagesHr.editor.failureUnavailable)).toHaveCount(0);
    await note.scrollIntoViewIfNeeded();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/poslije-${width}.png` });
  });
});
