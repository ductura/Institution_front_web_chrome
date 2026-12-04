// ED-CIJELI: what the student types reaches the server and comes back after a reload. The invented server keeps the
// document of the last evidence/commit (the exact JCS bytes the editor sends) and answers the next evidence/open with
// it; the reload is a fresh browser context, so nothing comes from the device's own journal. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const TYPED = "Izmišljena rečenica koja mora preživjeti osvježavanje";

/** The invented server: evidence/open answers the stored document; every commit stores its document and waits. */
async function serve(page: Page, stored: { document: string }, commits: string[]) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      const body = JSON.parse(request.postData() ?? "{}") as { document?: string };
      if (typeof body.document === "string") commits.push(body.document);
      return;
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    const bytes = Buffer.from(stored.document, "base64");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: stored.document,
    } });
  });
}

async function open(page: Page) {
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

test("typed text is sent to the server and is there after a reload in a fresh browser", async ({ page, browser, baseURL }) => {
  const stored = { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") };
  const commits: string[] = [];
  await serve(page, stored, commits);
  const editor = await open(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(` ${TYPED}`);
  await expect.poll(() => commits.some((d) => Buffer.from(d, "base64").toString("utf8").includes(TYPED)), { timeout: 30_000 }).toBe(true);

  // The server now holds the last document sent; a new browser (no local journal) reads only what the server gives.
  stored.document = [...commits].reverse().find((d) => Buffer.from(d, "base64").toString("utf8").includes(TYPED))!;
  const fresh = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const again = await fresh.newPage();
  await serve(again, stored, []);
  const reopened = await open(again);
  await expect(reopened).toContainText(TYPED);
  await fresh.close();
});
