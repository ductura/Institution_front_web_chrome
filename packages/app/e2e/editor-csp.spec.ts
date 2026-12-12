// WEB-CSP-INLINE-STIL: the work page (editor) runs under the page policy (style-src 'self', no 'unsafe-inline'), so a
// style attribute in the server markup, an innerHTML string or setAttribute("style"), or a <style> element, is
// refused and the browser reports it. Opening the editor and typing must report no refused style.
// The server is the VIZ "puno" scenario; every text is invented.
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Violation = { directive: string; blocked: string; source: string; line: number; sample: string };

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

async function openEditor(page: Page) {
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = generated.answer("student", req.method(), new URL(req.url()).pathname);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  return sheet;
}

// The spell checker (packages/lekta, hunspell-asm) loads its WebAssembly from a data: URL and compiles it, which the
// policy refuses (connect-src, script-src without 'wasm-unsafe-eval'). That is not a style and is fixed in LEKTA-CSP-WASM, without
// weakening the policy; when it is, this list becomes empty.
const KNOWN_NON_STYLE = ["connect-src data", "script-src wasm-eval"];

for (const width of [1440, 400]) {
  test(`the work page reports no CSP violation at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const logged = await watch(page);
    const sheet = await openEditor(page);
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.insertText(" Izmišljena rečenica za provjeru pravila stranice.");
    // Let late effects (worker start, deferred panels, the save) run before counting.
    await page.waitForLoadState("networkidle");
    const violations = await page.evaluate(() => window.__cspViolations ?? []);
    const report = JSON.stringify(violations, null, 1);
    // No style is refused: not a <style> element, not a style attribute.
    expect(violations.filter((v) => v.directive.startsWith("style-src")), report).toEqual([]);
    // Anything else is a known case, so a new violation still fails here. A subset: whether the spell checker has
    // tried its WebAssembly yet by now depends on timing, and its absence is no failure.
    const rest = violations.filter((v) => !v.directive.startsWith("style-src")).map((v) => `${v.directive} ${v.blocked}`);
    expect([...new Set(rest)].filter((r) => !KNOWN_NON_STYLE.includes(r)), report).toEqual([]);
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
