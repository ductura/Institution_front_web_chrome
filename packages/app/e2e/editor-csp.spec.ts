// WEB-CSP-INLINE-STIL: the work page (editor) runs under the page policy (style-src 'self', no 'unsafe-inline'), so a
// style attribute in the server markup, an innerHTML string or setAttribute("style"), or a <style> element, is
// refused and the browser reports it. Opening the editor and typing must report no refused style.
// The server is the VIZ "puno" scenario; every text is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { openDraft } from "./fixtures/editor-draft";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Violation = { directive: string; blocked: string; source: string; line: number; sample: string };

// With Tiptap's inline style injection disabled, both roles still need
// the external stylesheet to preserve consecutive spaces in the manuscript.
for (const role of ["student", "teacher"] as const) {
  test(`${role} draft preserves manuscript whitespace without injected CSS`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openDraft(page, role);
    const manuscript = page.locator(".ProseMirror.manuscript").first();
    for (const [width, height] of [[320, 568], [844, 390], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await expect(manuscript).toHaveCSS("white-space", /^(pre-wrap|break-spaces)$/);
      await expect(manuscript.locator("p").first()).toHaveCSS("white-space", /^(pre-wrap|break-spaces)$/);
    }
  });
}

declare global {
  interface Window { __cspViolations?: Violation[] }
}

async function watch(page: Page) {
  // Registered before any page script, so violations of the first paint are counted too.
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations!.push({
        directive: event.violatedDirective, blocked: event.blockedURI, source: event.sourceFile,
        line: event.lineNumber, sample: event.sample,
      });
    });
  });
  const logged: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) logged.push(message.text());
  });
  return logged;
}

/** What `evidence/open` answers for a work whose block formula is `tex`. */
function workWithFormula(body: string | undefined, tex: string) {
  const manuscript = structuredClone(FIXTURE_V4);
  manuscript.nodes = manuscript.nodes.filter((node) => node.type !== "image" && node.type !== "heading");
  for (const node of manuscript.nodes) if (node.type === "formula") node.tex = tex;
  const jcs = canonicalizeJcs(manuscript);
  const result = JSON.parse(body ?? "{}");
  delete result.schemaVersion;
  return {
    ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
    documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
  };
}

async function openEditor(page: Page, tex?: string) {
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (tex && path === "/api/v1/evidence/commit") return undefined;
    if (tex && path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["formula"] } });
    const result = generated.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    if (tex && path === "/api/v1/evidence/open") return route.fulfill({ json: workWithFormula(result.body, tex) });
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  return sheet;
}

// The spell checker is pure JavaScript (packages/lekta/dict/spell, LEKTA-PRAVOPIS-PREBACI): no WebAssembly and no
// data: fetch, so the page reports no CSP violation of any kind and every one fails this test.

for (const width of [1440, 400]) {
  test(`the work page reports no CSP violation at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const logged = await watch(page);
    const sheet = await openEditor(page);
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText(" Ogledna rečenica za provjeru pravila stranice.");
    // Let late effects (worker start, deferred panels, the save) run before counting.
    await page.waitForLoadState("networkidle");
    const violations = await page.evaluate(() => window.__cspViolations ?? []);
    const report = JSON.stringify(violations, null, 1);
    // No style is refused: not a <style> element, not a style attribute.
    expect(violations.filter((v) => v.directive.startsWith("style-src")), report).toEqual([]);
    // Nor anything else: no violation at all is allowed.
    expect(violations, report).toEqual([]);
    // The console says the same: no refused style among its policy messages.
    expect(logged.filter((text) => /style-src/.test(text))).toEqual([]);
    // And the shell's own rules (panel widths, "only headings") are in force, adopted as a constructed sheet:
    // no violation above could also mean no rules at all.
    const adopted = await page.evaluate(() =>
      document.adoptedStyleSheets.map((s) => [...s.cssRules].map((r) => r.cssText).join("\n")).join("\n"));
    expect(adopted).toContain("--rail-w");
    expect(adopted).toContain("--panel-w");
  });
}

// ED-FORMULA-CSP: KaTeX lays a formula out with style attributes, which the policy refuses in an HTML string and in
// setAttribute("style"). Without them the parts of a formula lie on top of one another, so the places are measured.
test("a formula is laid out on the sheet and in its window without a refused style", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const logged = await watch(page);
  // The root takes its width from an SVG style, which katex.render also sets with setAttribute.
  const sheet = await openEditor(page, "\\frac{a_1}{b}+\\sum_{i=1}^{n} x_i+\\sqrt{c}");
  const formula = sheet.locator("[data-formula]").first();
  await formula.scrollIntoViewIfNeeded();
  await expect(formula.locator(".katex-html")).toBeVisible();
  const places = await formula.locator(".katex-html").evaluate((drawing) => {
    const box = (letter: string) => {
      const found = [...drawing.querySelectorAll(".mord.mathnormal")].find((el) => el.textContent === letter)!;
      const range = document.createRange();
      range.selectNodeContents(found);
      const { top, bottom, left, right } = range.getBoundingClientRect();
      return { middle: (top + bottom) / 2, top, bottom, left, right };
    };
    const { top, bottom } = drawing.querySelector(".frac-line")!.getBoundingClientRect();
    return { numerator: box("a"), denominator: box("b"), line: (top + bottom) / 2, upper: box("n"), lower: box("i"), sum: box("x") };
  });
  expect(places.numerator.middle, JSON.stringify(places)).toBeLessThan(places.line);
  expect(places.denominator.middle, JSON.stringify(places)).toBeGreaterThan(places.line);
  expect(places.upper.middle, JSON.stringify(places)).toBeLessThan(places.sum.middle);
  expect(places.lower.middle, JSON.stringify(places)).toBeGreaterThan(places.sum.middle);

  await formula.dblclick();
  await expect(page.getByRole("dialog", { name: "Formula", exact: true }).locator("math").first()).toBeVisible();
  expect(await page.evaluate(() => window.__cspViolations ?? [])).toEqual([]);
  expect(logged).toEqual([]);
});

// ED-FORMULA-OKVIR: a large negative space inside a formula would draw a part of it over the text around.
test("a formula is drawn in its own place, and an ordinary one is drawn whole", async ({ page }) => {
  // The editor is opened three times.
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const drawn = async (tex: string) => {
    const sheet = await openEditor(page, tex);
    const drawing = sheet.locator("[data-formula] .katex-html").first();
    await drawing.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.evaluate(() => document.fonts.ready);
    /** Where the plain `x` stands, and the room KaTeX parts may reach out into. */
    const place = await drawing.locator(".mathnormal", { hasText: "x" }).first().evaluate((el) => {
      const { left, top } = el.getBoundingClientRect();
      return { left, top, room: 2 * parseFloat(getComputedStyle(el).fontSize) };
    });
    return { drawing, place };
  };
  /** The largest change of a colour (0 to 255) in the view when the drawing is changed: 0 means it could not be seen there. */
  const seen = async (drawing: Locator, clip: { x: number; y: number; width: number; height: number }, change: (el: Element) => void) => {
    const before = await page.screenshot({ clip, caret: "hide" });
    await drawing.evaluate(change);
    const after = await page.screenshot({ clip, caret: "hide" });
    return page.evaluate(async (pictures) => {
      const [one, two] = await Promise.all(pictures.map(async (picture) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(picture), (c) => c.charCodeAt(0))], { type: "image/png" }));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      }));
      return one!.reduce((most, value, i) => Math.max(most, Math.abs(value - two![i]!)), 0);
    }, [before.toString("base64"), after.toString("base64")]);
  };
  const hide = (el: Element) => { (el as HTMLElement).style.visibility = "hidden"; };

  const up = await drawn(String.raw`x\\[-12em]ZZZ`);
  const height = 6 * up.place.room;
  expect.soft(await seen(up.drawing, { x: up.place.left - 100, y: up.place.top - up.place.room - height, width: 300, height }, hide), "above").toBe(0);
  const left = await drawn(String.raw`\mathllap{ZZZ\hspace{12em}}x`);
  const beside = { x: left.place.left - 300, y: left.place.top - 20, width: 300 - left.place.room, height: 60 };
  expect.soft(await seen(left.drawing, beside, hide), "beside").toBe(0);

  const { drawing } = await drawn(String.raw`\left(\frac{a_1}{\smash{b^{2}}}\right)+\sum_{i=1}^{n} f_i+\mathllap{xy}\sqrt{\hat{c}}\ne d`);
  const box = (await drawing.boundingBox())!;
  const whole = { x: box.x, y: box.y - 40, width: box.width, height: box.height + 80 };
  const noClip = (el: Element) => { for (const part of el.querySelectorAll<HTMLElement>(".katex-base")) part.style.clipPath = "none"; };
  const noRoom = (el: Element) => { for (const part of el.querySelectorAll<HTMLElement>(".katex-base")) part.style.clipPath = "inset(0)"; };
  // A clip may shade the edge of a letter by a few steps; a cut letter is far more.
  const SHADE = 8;
  expect(await seen(drawing, whole, noClip), "without the clip").toBeLessThanOrEqual(SHADE);
  // The comparison does see a cut and a drawing: with no room around the parts, and hidden, it differs.
  expect(await seen(drawing, whole, noRoom), "cut").toBeGreaterThan(100);
  expect(await seen(drawing, whole, hide), "hidden").toBeGreaterThan(100);
});
