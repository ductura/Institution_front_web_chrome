import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { setTheme, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
// The same work with every formula taken out, for a work that does not need the library to open.
const plain = { ...manuscript, nodes: manuscript.nodes.filter((node) => !JSON.stringify(node).includes('"formula"') && !JSON.stringify(node).includes('"inlineFormula"')) };

async function openWork(page: Page, document: typeof manuscript = manuscript, beforeFirstPress?: () => Promise<void>) {
  const jcs = canonicalizeJcs(document);
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["formula"] } });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await beforeFirstPress?.();
  await skipGuide(page);
  return editor;
}

// KaTeX loads on demand (src/host/editor/formula/katex.ts). Its chunk is known by a message only KaTeX holds.
async function watchLibrary(page: Page, failing: () => boolean) {
  const loads = { count: 0 };
  await page.route("**/_next/static/**/*.js*", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes("KaTeX parse error")) return route.fulfill({ response, body });
    loads.count += 1;
    return failing() ? route.abort() : route.fulfill({ response, body });
  });
  return loads;
}

test("a stored work shows its formulas drawn the first time it shows them", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { undrawn: 0, drawn: 0 };
    (window as unknown as { formulas: typeof seen }).formulas = seen;
    new MutationObserver(() => {
      for (const node of document.querySelectorAll(".ProseMirror [data-formula], .ProseMirror [data-inline-formula]")) {
        if (node.querySelector(".katex")) seen.drawn += 1;
        else seen.undrawn += 1;
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const editor = await openWork(page);
  await expect(editor.locator("[data-formula] .katex").first()).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { formulas: { undrawn: number; drawn: number } }).formulas);
  expect(seen.drawn).toBeGreaterThan(0);
  expect(seen.undrawn).toBe(0);
});

test("a library that cannot load is said, keeps the formula and draws it once the connection is back", async ({ page }) => {
  let offline = true;
  await watchLibrary(page, () => offline);
  const editor = await openWork(page);
  const formula = editor.locator("[data-formula]").first();
  await expect(formula).toContainText("prikaz formule nije se učitao; zapis je sačuvan");
  const tex = await formula.getAttribute("data-tex");
  expect(tex).toBeTruthy();
  await expect(formula).toContainText(tex!);
  // Pictures for docs/snimke/brzina-formule are taken with SNIMKE=1.
  if (process.env.SNIMKE === "1") {
    const folder = "../../docs/snimke/brzina-formule";
    mkdirSync(folder, { recursive: true });
    for (const width of [1440, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await formula.scrollIntoViewIfNeeded();
        await settle(page);
        await page.screenshot({ path: `${folder}/nije-ucitano-${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
      }
    }
  }
  offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(formula.locator(".katex")).toBeVisible();
  await expect(formula).toHaveAttribute("data-tex", tex!);
});

test("a work without formulas opens without the library and fetches it once it is in use", async ({ page }) => {
  const loads = await watchLibrary(page, () => false);
  // Skipping the tour is already a press, and the first press fetches the library: count before it.
  const editor = await openWork(page, plain, async () => expect(loads.count).toBe(0));
  await editor.click();
  await expect.poll(() => loads.count).toBeGreaterThan(0);
});
