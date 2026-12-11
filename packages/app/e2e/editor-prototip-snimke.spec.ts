// ED-CIJELI: screenshots of the student's editor next to the prototype (docs/prototip/editor/index.html) at the
// widths of the SPREMAN evidence (1440, 1250, 1050, 400). A tool, not a check: it runs only with SNIMKE set and
// writes the pairs to test-results/snimke. The app opens the shared v4 fixture through the invented server, as in
// editor-table-bar.spec.ts. Every value is invented.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, extname, join } from "node:path";

import { T1 } from "../test-fakes/viz-scenariji";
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

test.skip(!process.env.SNIMKE, "a screenshot tool, run with SNIMKE=1");

/** The app on the VIZ scenario "prototip": the work T1 carries the prototype's own text, sources and comments. */
async function openApp(page: Page) {
  const fake = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    return route.fulfill(response);
  });
  // The thesis lives on the device (left-model.ts storageKey "thread"); the prototype's sample has its own (app.js).
  await page.addInitScript(({ key, question }) => localStorage.setItem(key, JSON.stringify({ question, hypotheses: [] })), {
    key: `ductura.editor.left.thread:${T1}`,
    question: "Redovito čitanje naglas u prvim razredima povezano je s većim rječnikom djece, ali izvori se razlikuju u tome koliko i zašto.",
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await caretInFirstParagraph(page, "app");
}

/**
 * The same caret in both: in the first plain paragraph, without scrolling. The two documents begin differently (the
 * prototype's with its "Naslov rada" heading, the app's with a chapter, its title being the work's), so a caret at the
 * start would show the chapter's context button (toolbar2.js ctx: a heading above level 1) in the app alone.
 */
async function caretInFirstParagraph(page: Page, which: "app" | "prototype") {
  await page.evaluate((w) => {
    type Ed = { state: { doc: { descendants: (f: (n: { type: { name: string } }, pos: number) => boolean | void) => void } }; commands: { setTextSelection: (at: number) => boolean } };
    const ed = w === "prototype"
      ? (window as unknown as { DU: { editor: Ed } }).DU.editor
      : (document.querySelector(".ProseMirror") as unknown as { editor: Ed }).editor;
    let at = -1;
    ed.state.doc.descendants((node, pos) => {
      if (at < 0 && node.type.name === "paragraph") at = pos + 1;
      return at < 0;
    });
    if (at > 0) ed.commands.setTextSelection(at);
  }, which);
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
  // The prototype opens its own first-steps guide; the app skips its guide too (skipGuide).
  // It opens a moment after the boot, so wait for it rather than look once.
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  if (await skip.waitFor({ timeout: 3_000 }).then(() => true, () => false)) await skip.click();
  await expect(skip).toBeHidden();
  await caretInFirstParagraph(page, "prototype");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  expect(errors, "the prototype boots without errors").toEqual([]);
}

/** The tool row's controls as `name x+width`, left to right, to diff the two rows by number (written next to the shots). */
async function rowControls(page: Page): Promise<string> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, select")]
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.top >= 46 && box.bottom <= 96)
      .sort((a, b) => a.box.left - b.box.left)
      .map(({ el, box }) => {
        const name = (el.getAttribute("aria-label") ?? el.getAttribute("title") ?? el.textContent ?? "").trim().slice(0, 18);
        return `${name} ${Math.round(box.left)}+${Math.round(box.width)}`;
      })
      .join("\n"),
  );
}

/** The right panel's text blocks as `tag text x`, top to bottom, to diff the two panels by number (written next to the shots). */
async function panelBlocks(page: Page): Promise<string> {
  return page.evaluate(() => {
    const edge = window.innerWidth - 340;
    return [...document.querySelectorAll<HTMLElement>("h2, h3, h4, b, summary, button, input, p")]
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.left >= edge && box.top >= 96 && box.bottom <= window.innerHeight - 30)
      .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left)
      .map(({ el, box }) => `${el.tagName.toLowerCase()} ${(el.textContent ?? el.getAttribute("placeholder") ?? "").trim().slice(0, 22)} ${Math.round(box.left)},${Math.round(box.top)} h${Math.round(box.height)} p${getComputedStyle(el).padding} lh${getComputedStyle(el).lineHeight}`)
      .join("\n");
  });
}

test.setTimeout(90_000);

for (const width of [1440, 1250, 1050, 400]) {
  test(`${width}: prototype and app`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPrototype(page);
    await page.screenshot({ path: join(OUT, `${width}-prototip.png`) });
    const prototypeRow = await rowControls(page);
    const prototypePanel = await panelBlocks(page);
    await openApp(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(OUT, `${width}-aplikacija.png`) });
    await writeFile(join(OUT, `${width}-red.txt`), `PROTOTIP\n${prototypeRow}\n\nAPLIKACIJA\n${await rowControls(page)}\n`);
    await writeFile(join(OUT, `${width}-panel.txt`), `PROTOTIP\n${prototypePanel}\n\nAPLIKACIJA\n${await panelBlocks(page)}\n`);
  });
}
