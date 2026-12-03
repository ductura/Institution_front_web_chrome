// ED-CIJELI: screenshots of the student's editor next to the prototype (docs/prototip/editor/index.html) at the
// widths of the SPREMAN evidence (1440, 1250, 1050, 400). A tool, not a check: it runs only with SNIMKE set and
// writes the pairs to test-results/snimke. The app opens the shared v4 fixture through the invented server, as in
// editor-table-bar.spec.ts. Every value is invented.
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROTOTYPE = pathToFileURL(join(HERE, "..", "..", "..", "docs", "prototip", "editor", "index.html")).href;
const OUT = join(HERE, "..", "test-results", "snimke");
const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

test.skip(!process.env.SNIMKE, "a screenshot tool, run with SNIMKE=1");

async function openApp(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const width of [1440, 1250, 1050, 400]) {
  test(`${width}: prototype and app`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PROTOTYPE);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-prototip.png`) });
    await openApp(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-aplikacija.png`) });
  });
}
