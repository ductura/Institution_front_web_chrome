// ED-CIJELI: screenshots of the student's editor next to the prototype (docs/prototip/editor/index.html) at the
// widths of the SPREMAN evidence (1440, 1250, 1050, 400). A tool, not a check: it runs only with SNIMKE set and
// writes the pairs to test-results/snimke. The app opens the shared v4 fixture through the invented server, as in
// editor-table-bar.spec.ts. Every value is invented.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, extname, join } from "node:path";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROTOTYPE_DIR = join(HERE, "..", "..", "..", "docs", "prototip", "editor");
// The prototype's third-party bundles (Tiptap, KaTeX, pdf.js, spell) are not in this repo; they come from the
// prototype's own vendor folder (ductura/.github prototipovi/editor/vendor), given as PROTOTIP_VENDOR.
const VENDOR_DIR = process.env.PROTOTIP_VENDOR ?? "";
const PROTOTYPE_ORIGIN = "http://prototip.test";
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

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain", ".wasm": "application/wasm" };

/** Serves the prototype over http (its samples and rules are fetched, which file:// refuses) and waits for its boot. */
async function openPrototype(page: Page) {
  if (!VENDOR_DIR) throw new Error("PROTOTIP_VENDOR must name the prototype's vendor folder");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${PROTOTYPE_ORIGIN}/**`, async (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, "") || "index.html";
    const file = rel.startsWith("vendor/") ? join(VENDOR_DIR, rel.slice("vendor/".length)) : join(PROTOTYPE_DIR, rel);
    try {
      return await route.fulfill({ body: await readFile(file), contentType: TYPES[extname(file)] ?? "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
  await page.goto(`${PROTOTYPE_ORIGIN}/index.html`);
  await page.waitForFunction(() => Boolean((window as unknown as { DU?: { editor?: unknown } }).DU?.editor), undefined, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  expect(errors, "the prototype boots without errors").toEqual([]);
}

test.setTimeout(90_000);

for (const width of [1440, 1250, 1050, 400]) {
  test(`${width}: prototype and app`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPrototype(page);
    await page.screenshot({ path: join(OUT, `${width}-prototip.png`) });
    await openApp(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-aplikacija.png`) });
  });
}
